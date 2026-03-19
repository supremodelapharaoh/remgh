import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const url = new URL(req.url);
    const token = url.searchParams.get("token");

    if (!token) {
      return new Response(JSON.stringify({ error: "Token is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find recipient by action_token
    const { data: recipient, error: findErr } = await supabase
      .from("reminder_recipients")
      .select("id, email, reminder_id")
      .eq("action_token", token)
      .maybeSingle();

    if (findErr || !recipient) {
      return new Response(JSON.stringify({ error: "Invalid or expired link" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get reminder details
    const { data: reminder, error: remErr } = await supabase
      .from("reminders")
      .select("id, title, message, scheduled_datetime, timezone, priority")
      .eq("id", recipient.reminder_id)
      .maybeSingle();

    if (remErr || !reminder) {
      return new Response(JSON.stringify({ error: "Reminder not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Log the calendar download action
    await supabase.from("recipient_actions").insert({
      reminder_recipient_id: recipient.id,
      action: "calendar_downloaded",
      email: recipient.email,
      metadata: { reminder_id: reminder.id },
    });

    // Build ICS
    const start = new Date(reminder.scheduled_datetime);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const uid = `${reminder.id}-${recipient.id}@remgh`;

    const formatICSDate = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//RemGH//Reminder//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTART:${formatICSDate(start)}`,
      `DTEND:${formatICSDate(end)}`,
      `SUMMARY:${escapeICS(reminder.title)}`,
      `DESCRIPTION:${escapeICS(reminder.message || "")}`,
      `STATUS:CONFIRMED`,
      `PRIORITY:${reminder.priority === "high" ? 1 : reminder.priority === "low" ? 9 : 5}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      `DESCRIPTION:Reminder: ${escapeICS(reminder.title)}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const filename = `reminder-${reminder.id.slice(0, 8)}.ics`;

    return new Response(ics, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function escapeICS(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
