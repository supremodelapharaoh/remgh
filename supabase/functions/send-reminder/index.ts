import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL");

    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!fromEmail) {
      return new Response(JSON.stringify({ error: "FROM_EMAIL not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const now = new Date().toISOString();
    const { data: reminders, error } = await supabase
      .from("reminders")
      .select("*")
      .eq("status", "scheduled")
      .lte("scheduled_datetime", now);

    if (error) throw error;

    const results = [];
    for (const reminder of reminders ?? []) {
      try {
        const scheduledStr = new Date(reminder.scheduled_datetime).toLocaleString("en-US", {
          dateStyle: "full",
          timeStyle: "short",
        });

        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [reminder.email],
            subject: `Reminder: ${reminder.title}`,
            html: `
              <div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
                <div style="text-align: center; margin-bottom: 24px;">
                  <span style="font-size: 36px;">⏰</span>
                </div>
                <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">${reminder.title}</h1>
                <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px; text-align: center;">
                  ${reminder.message || "This is your scheduled reminder."}
                </p>
                <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
                  <table style="width: 100%; font-size: 14px; color: #4b5563;">
                    <tr><td style="padding: 4px 0; font-weight: 600;">Scheduled</td><td style="padding: 4px 0;">${scheduledStr}</td></tr>
                    <tr><td style="padding: 4px 0; font-weight: 600;">Priority</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.priority}</td></tr>
                    <tr><td style="padding: 4px 0; font-weight: 600;">Repeat</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.repeat_type}</td></tr>
                  </table>
                </div>
                <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">Sent by Email Reminder App</p>
              </div>
            `,
          }),
        });

        if (emailRes.ok) {
          await supabase.from("reminders").update({ status: "sent" }).eq("id", reminder.id);

          if (reminder.repeat_type !== "none") {
            const nextDate = new Date(reminder.scheduled_datetime);
            if (reminder.repeat_type === "daily") nextDate.setDate(nextDate.getDate() + 1);
            else if (reminder.repeat_type === "weekly") nextDate.setDate(nextDate.getDate() + 7);
            else if (reminder.repeat_type === "monthly") nextDate.setMonth(nextDate.getMonth() + 1);

            await supabase.from("reminders").insert({
              user_id: reminder.user_id,
              title: reminder.title,
              message: reminder.message,
              email: reminder.email,
              scheduled_datetime: nextDate.toISOString(),
              timezone: reminder.timezone,
              repeat_type: reminder.repeat_type,
              priority: reminder.priority,
            });
          }

          results.push({ id: reminder.id, status: "sent" });
        } else {
          const errBody = await emailRes.text();
          await supabase.from("reminders").update({ status: "failed" }).eq("id", reminder.id);
          results.push({ id: reminder.id, status: "failed", error: errBody });
        }
      } catch (e) {
        await supabase.from("reminders").update({ status: "failed" }).eq("id", reminder.id);
        results.push({ id: reminder.id, status: "failed", error: String(e) });
      }
    }

    return new Response(JSON.stringify({ processed: results.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
