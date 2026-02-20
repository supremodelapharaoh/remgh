import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function normalizeGhanaPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "");
  if (/^0\d{9}$/.test(digits)) return "233" + digits.slice(1);
  if (/^233\d{9}$/.test(digits)) return digits;
  if (/^\+233\d{9}$/.test(digits)) return digits.slice(1);
  return null;
}

function buildSmsText(opts: { subject?: string; message: string; time: string; branded: boolean }): string {
  const lines: string[] = [];
  if (opts.branded) lines.push("RemGH Reminder:");
  if (opts.subject) lines.push(opts.subject);
  lines.push(opts.message);
  lines.push(`Time: ${opts.time}`);
  return lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Auth check — must be admin
    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Not authenticated" }, 401);

    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) return json({ error: "Invalid token" }, 401);

    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "Admin access required" }, 403);

    const body = await req.json();
    const { phone_number, subject, message, time: timeStr, branded } = body as {
      phone_number: string;
      subject?: string;
      message: string;
      time?: string;
      branded?: boolean;
    };

    if (!phone_number || !message) {
      return json({ error: "phone_number and message are required" }, 400);
    }

    const normalizedPhone = normalizeGhanaPhone(phone_number);
    if (!normalizedPhone) {
      return json({ error: "Invalid Ghana phone number. Use 024XXXXXXX, +233XXXXXXXXX, or 233XXXXXXXXX." }, 400);
    }

    // Check app_settings
    const { data: settings } = await supabase
      .from("app_settings")
      .select("sms_enabled, sms_sender_id")
      .eq("id", 1)
      .maybeSingle();

    if (!settings?.sms_enabled) {
      return json({ error: "SMS is disabled in system settings." }, 400);
    }

    // Get Arkesel API key
    const { data: apiKeyRow } = await supabase
      .from("integration_secrets")
      .select("value")
      .eq("name", "ARKESEL_API_KEY")
      .maybeSingle();

    if (!apiKeyRow?.value) {
      return json({ error: "ARKESEL_API_KEY not configured. Add it under Integration Keys." }, 500);
    }

    const displayTime = timeStr || new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
    const smsText = buildSmsText({
      subject: subject || undefined,
      message,
      time: displayTime,
      branded: branded !== false, // default branded for admin test
    });

    // Send via Arkesel (GET with query params)
    const smsUrl = new URL("https://sms.arkesel.com/sms/api");
    smsUrl.searchParams.set("action", "send-sms");
    smsUrl.searchParams.set("api_key", apiKeyRow.value);
    smsUrl.searchParams.set("to", normalizedPhone);
    smsUrl.searchParams.set("from", settings.sms_sender_id || "RemGH");
    smsUrl.searchParams.set("sms", smsText);

    const smsRes = await fetch(smsUrl.toString(), { method: "GET" });

    const providerResponse = await smsRes.text();
    const success = smsRes.ok;

    // Log to delivery_logs
    await supabase.from("delivery_logs").insert({
      channel: "sms",
      recipient: normalizedPhone,
      status: success ? "sent" : "failed",
      provider_response: JSON.stringify({ sms_text: smsText, arkesel_response: providerResponse }).slice(0, 1000),
      error_message: success ? null : providerResponse.slice(0, 500),
    });

    return json({
      success,
      sms_text: smsText,
      provider_response: providerResponse,
      phone: normalizedPhone,
    });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
