import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonRes(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const { token, action } = await req.json();

    if (!token || !action) {
      return jsonRes({ error: "token and action are required" }, 400);
    }

    if (!["acknowledged", "completed"].includes(action)) {
      return jsonRes({ error: "action must be 'acknowledged' or 'completed'" }, 400);
    }

    // Find recipient by action_token
    const { data: recipient, error: findErr } = await supabase
      .from("reminder_recipients")
      .select("id, email, status, reminder_id, stop_alerts")
      .eq("action_token", token)
      .maybeSingle();

    if (findErr || !recipient) {
      return jsonRes({ error: "Invalid or expired token" }, 404);
    }

    // Idempotency checks
    if (action === "completed" && recipient.status === "completed") {
      return jsonRes({ success: true, action, message: "This reminder was already marked as completed.", already: true });
    }
    if (action === "acknowledged" && (recipient.status === "acknowledged" || recipient.status === "completed")) {
      const msg = recipient.status === "completed"
        ? "This reminder was already marked as completed."
        : "This reminder was already acknowledged.";
      return jsonRes({ success: true, action, message: msg, already: true });
    }

    const now = new Date().toISOString();

    if (action === "acknowledged") {
      await supabase
        .from("reminder_recipients")
        .update({
          status: "acknowledged",
          acknowledged_at: now,
        })
        .eq("id", recipient.id);
    } else if (action === "completed") {
      await supabase
        .from("reminder_recipients")
        .update({
          status: "completed",
          completed_at: now,
          stop_alerts: true,
        })
        .eq("id", recipient.id);
    }

    // Insert audit record
    await supabase.from("recipient_actions").insert({
      reminder_recipient_id: recipient.id,
      action,
      email: recipient.email,
      metadata: { reminder_id: recipient.reminder_id },
    });

    return jsonRes({
      success: true,
      action,
      message: action === "acknowledged"
        ? "Thanks, this reminder has been acknowledged."
        : "Thanks, this reminder has been marked as completed.",
    });
  } catch (error) {
    return jsonRes({ error: String(error) }, 500);
  }
});
