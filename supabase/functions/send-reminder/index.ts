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

    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Find reminders that are due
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
        // Send email via Resend
        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: "Email Reminder <onboarding@resend.dev>",
            to: [reminder.email],
            subject: `Reminder: ${reminder.title}`,
            html: `
              <div style="font-family: Inter, system-ui, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px;">
                <h2 style="color: #2563EB;">⏰ ${reminder.title}</h2>
                <p style="color: #374151; line-height: 1.6;">${reminder.message || "This is your scheduled reminder."}</p>
                <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
                <p style="color: #6b7280; font-size: 14px;">
                  Scheduled: ${new Date(reminder.scheduled_datetime).toLocaleString()}<br/>
                  Priority: ${reminder.priority}
                </p>
              </div>
            `,
          }),
        });

        if (emailRes.ok) {
          await supabase.from("reminders").update({ status: "sent" }).eq("id", reminder.id);

          // Handle repeat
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
