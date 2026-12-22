import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_ARKESEL_SCHEDULE_URL = "https://sms.arkesel.com/sms/api";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeProviderSuccess(raw: string): { success: boolean; parsed: unknown } {
  let parsed: any = raw;
  try { parsed = JSON.parse(raw); } catch { /* legacy endpoint may return plain text */ }
  const text = typeof parsed === "string" ? parsed : JSON.stringify(parsed);
  const success =
    parsed?.code === "ok" ||
    parsed?.status === "success" ||
    /sms scheduled successfully/i.test(text);
  return { success, parsed };
}

function formatArkeselSchedule(iso: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone || "Africa/Accra",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}-${get("month")}-${get("year")} ${get("hour") }:${get("minute")} ${get("dayPeriod").toUpperCase()}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !serviceKey || !anonKey) return json({ error: "Supabase environment is incomplete" }, 500);

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Not authenticated" }, 401);

  const supabase = createClient(supabaseUrl, serviceKey);
  const authClient = createClient(supabaseUrl, anonKey);
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user) return json({ error: "Invalid session" }, 401);
  const { data: role } = await supabase.from("user_roles").select("role")
    .eq("user_id", user.id).eq("role", "admin").maybeSingle();
  if (!role) return json({ error: "Admin access required" }, 403);

  try {
    const { reminder_id } = await req.json();
    if (!reminder_id) return json({ error: "reminder_id is required" }, 400);

    const { data: reminder, error: reminderError } = await supabase.from("reminders")
      .select("id,user_id,is_guest,title,message,scheduled_datetime,timezone,delivery_channels,channel,sms_recipients,overall_status,sms_schedule_status,sms_credits_deducted")
      .eq("id", reminder_id).maybeSingle();
    if (reminderError) throw reminderError;
    if (!reminder) return json({ error: "Reminder not found" }, 404);

    const channels: string[] = reminder.delivery_channels ?? [reminder.channel || "email"];
    const recipients: string[] = reminder.sms_recipients ?? [];
    if (!channels.includes("sms") && !channels.includes("whatsapp")) {
      return json({ success: true, skipped: true, reason: "No SMS channel on this reminder" });
    }
    if (reminder.overall_status !== "approved" && reminder.overall_status !== "scheduled") {
      return json({ error: "Only approved reminders can be scheduled" }, 409);
    }
    if (reminder.sms_schedule_status === "scheduled") {
      return json({ success: true, already_scheduled: true });
    }
    if (reminder.sms_schedule_status === "unknown") {
      return json({ error: "The previous Arkesel request has an unknown outcome. Check the Arkesel dashboard before retrying." }, 409);
    }
    if (!recipients.length || !reminder.user_id || reminder.is_guest) {
      return json({ error: "SMS scheduling requires an authenticated user and at least one SMS recipient" }, 400);
    }

    const scheduledAt = new Date(reminder.scheduled_datetime);
    if (!Number.isFinite(scheduledAt.getTime())) return json({ error: "Invalid scheduled date" }, 400);
    if (scheduledAt.getTime() <= Date.now() + 60_000) {
      await supabase.from("reminders").update({ sms_schedule_status: "fallback" }).eq("id", reminder.id);
      return json({ success: true, fallback: true, reason: "Reminder is due or too close to schedule; hourly delivery will handle it." });
    }

    const { data: subscription } = await supabase.from("subscriptions")
      .select("status,plan").eq("user_id", reminder.user_id).maybeSingle();
    const { data: planRow } = await supabase.from("user_plans")
      .select("plan").eq("user_id", reminder.user_id).maybeSingle();
    const premium = (subscription?.status === "active" && subscription?.plan === "premium") || planRow?.plan === "premium";
    if (!premium) return json({ error: "Premium plan is required for SMS reminders" }, 403);

    const [{ data: keyRow }, { data: endpointRow }, { data: appSettings }] = await Promise.all([
      supabase.from("integration_secrets").select("value").eq("name", "ARKESEL_API_KEY").maybeSingle(),
      supabase.from("integration_secrets").select("value").eq("name", "ARKESEL_SCHEDULE_API_URL").maybeSingle(),
      supabase.from("app_settings").select("sms_sender_id").eq("id", 1).maybeSingle(),
    ]);
    if (!keyRow?.value) return json({ error: "ARKESEL_API_KEY is not configured" }, 400);

    const smsLines = [reminder.title, reminder.message || "", `Time: ${scheduledAt.toLocaleString("en-GB", { timeZone: reminder.timezone || "Africa/Accra", dateStyle: "medium", timeStyle: "short" })}`];
    const smsText = smsLines.filter(Boolean).join("\n");
    const segments = Math.ceil(smsText.length / 120) || 1;
    const credits = segments * recipients.length;

    // Claim this reminder before contacting the provider to prevent duplicate scheduling.
    const { data: claimed, error: claimError } = await supabase.from("reminders")
      .update({ sms_schedule_status: "scheduling" })
      .eq("id", reminder.id)
      .in("sms_schedule_status", ["not_scheduled", "failed"])
      .select("id").maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return json({ error: "This reminder is already being scheduled or has already been processed." }, 409);

    const { data: wallet } = await supabase.from("user_wallets").select("balance")
      .eq("user_id", reminder.user_id).maybeSingle();
    const balance = Number(wallet?.balance ?? 0);
    if (balance < credits) {
      await supabase.from("reminders").update({ sms_schedule_status: "failed" }).eq("id", reminder.id);
      return json({ error: `Insufficient SMS credits: need ${credits}, available ${balance}` }, 402);
    }

    // Reserve credits before the provider accepts the schedule.
    const { data: walletUpdate, error: walletError } = await supabase.from("user_wallets")
      .update({ balance: balance - credits, updated_at: new Date().toISOString() })
      .eq("user_id", reminder.user_id).eq("balance", balance).select("balance").maybeSingle();
    if (walletError || !walletUpdate) {
      await supabase.from("reminders").update({ sms_schedule_status: "failed" }).eq("id", reminder.id);
      return json({ error: "Wallet changed during scheduling. Please retry." }, 409);
    }

    await supabase.from("wallet_transactions").insert({
      user_id: reminder.user_id, type: "sms_deduction", amount: -credits, reference: reminder.id,
      metadata: { segments, recipients: recipients.length, channel: "sms", provider: "arkesel_scheduled" },
    });

    const endpoint = endpointRow?.value?.trim() || DEFAULT_ARKESEL_SCHEDULE_URL;
    let providerRaw = "";
    let requestDispatched = false;
    let responseReceived = false;
    try {
      const url = new URL(endpoint);
      url.searchParams.set("schedule", formatArkeselSchedule(reminder.scheduled_datetime, reminder.timezone || "Africa/Accra"));
      url.searchParams.set("api_key", keyRow.value);
      url.searchParams.set("to", recipients.join(","));
      url.searchParams.set("from", appSettings?.sms_sender_id || "RemGH");
      url.searchParams.set("sms", smsText);
      requestDispatched = true;
      const response = await fetch(url.toString(), { method: "GET" });
      responseReceived = true;
      providerRaw = await response.text();
      if (!response.ok) throw new Error(`Arkesel HTTP ${response.status}: ${providerRaw.slice(0, 400)}`);
      const outcome = normalizeProviderSuccess(providerRaw);
      if (!outcome.success) throw new Error(`Arkesel rejected schedule: ${providerRaw.slice(0, 400)}`);

      const { error: updateError } = await supabase.from("reminders").update({
        sms_schedule_status: "scheduled",
        sms_scheduled_at: new Date().toISOString(),
        sms_credits_deducted: credits,
        sms_schedule_response: outcome.parsed,
      }).eq("id", reminder.id);
      if (updateError) {
        // Provider may have accepted the request; do not retry automatically and risk duplicates.
        await supabase.from("reminders").update({
          sms_schedule_status: "unknown",
          sms_schedule_response: { response: providerRaw.slice(0, 1000), database_error: updateError.message },
        }).eq("id", reminder.id);
        return json({ error: "Arkesel may have accepted the SMS schedule, but RemGH could not save the confirmation. Check Arkesel before retrying." }, 502);
      }

      await supabase.from("delivery_logs").insert({
        reminder_id: reminder.id, recipient: recipients.join(","), channel: "sms",
        status: "scheduled", provider_response: providerRaw.slice(0, 1000),
      });
      return json({ success: true, scheduled: true, recipients: recipients.length, credits_deducted: credits });
    } catch (providerError) {
      const reason = String(providerError);
      // A timeout/network failure after dispatch is ambiguous: Arkesel may have accepted it.
      // Keep the reservation and block automatic retries to avoid duplicate SMS.
      if (requestDispatched && !responseReceived) {
        await supabase.from("reminders").update({
          sms_schedule_status: "unknown",
          sms_schedule_response: { error: reason, note: "Check Arkesel dashboard before retrying." },
        }).eq("id", reminder.id);
        await supabase.from("delivery_logs").insert({
          reminder_id: reminder.id, recipient: recipients.join(","), channel: "sms",
          status: "unknown", error_message: reason.slice(0, 500),
        });
        return json({ error: "Arkesel request outcome is unknown. Credits remain reserved; check the Arkesel dashboard before retrying." }, 502);
      }
      // A definite provider rejection/configuration failure can be refunded and handled by hourly fallback.
      const { data: walletNow } = await supabase.from("user_wallets").select("balance")
        .eq("user_id", reminder.user_id).maybeSingle();
      await supabase.from("user_wallets").update({
        balance: Number(walletNow?.balance ?? 0) + credits, updated_at: new Date().toISOString(),
      }).eq("user_id", reminder.user_id);
      await supabase.from("wallet_transactions").insert({
        user_id: reminder.user_id, type: "refund", amount: credits, reference: reminder.id,
        metadata: { reason: "Arkesel scheduling failed", channel: "sms" },
      });
      await supabase.from("reminders").update({
        sms_schedule_status: "failed",
        sms_schedule_response: { error: reason, response: providerRaw.slice(0, 1000) },
      }).eq("id", reminder.id);
      await supabase.from("delivery_logs").insert({
        reminder_id: reminder.id, recipient: recipients.join(","), channel: "sms",
        status: "failed", error_message: reason.slice(0, 500),
      });
      return json({ error: reason, fallback: true }, 502);
    }
  } catch (error) {
    return json({ error: String(error) }, 500);
  }
});
