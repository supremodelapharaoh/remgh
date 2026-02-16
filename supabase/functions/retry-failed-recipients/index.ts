import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_ATTEMPTS = 3;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    if (!resendApiKey || !fromEmail) {
      return new Response(JSON.stringify({ error: "Email config not set" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify admin
    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Not authenticated" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { authorization: authHeader } },
    });
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Not authenticated" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!role) {
      return new Response(JSON.stringify({ error: "Admin role required" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { reminder_id } = await req.json();
    if (!reminder_id) {
      return new Response(JSON.stringify({ error: "reminder_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get the reminder
    const { data: reminder } = await supabase
      .from("reminders")
      .select("*")
      .eq("id", reminder_id)
      .single();

    if (!reminder) {
      return new Response(JSON.stringify({ error: "Reminder not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get failed recipients under max attempts
    const { data: failedRecipients } = await supabase
      .from("reminder_recipients")
      .select("*")
      .eq("reminder_id", reminder_id)
      .eq("status", "failed")
      .lt("attempt_count", MAX_ATTEMPTS);

    if (!failedRecipients || failedRecipients.length === 0) {
      return new Response(JSON.stringify({ message: "No retryable recipients found." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const scheduledStr = new Date(reminder.scheduled_datetime).toLocaleString("en-US", {
      dateStyle: "full",
      timeStyle: "short",
    });

    let sentCount = 0;
    let failedCount = 0;

    for (const recipient of failedRecipients) {
      try {
        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipient.email],
            subject: `Reminder: ${reminder.title}`,
            html: `
              <div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
                <div style="text-align: center; margin-bottom: 24px;"><span style="font-size: 36px;">⏰</span></div>
                <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">${reminder.title}</h1>
                <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px; text-align: center;">${reminder.message || "This is your scheduled reminder."}</p>
                <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
                  <table style="width: 100%; font-size: 14px; color: #4b5563;">
                    <tr><td style="padding: 4px 0; font-weight: 600;">Scheduled</td><td style="padding: 4px 0;">${scheduledStr}</td></tr>
                    <tr><td style="padding: 4px 0; font-weight: 600;">Priority</td><td style="padding: 4px 0; text-transform: capitalize;">${reminder.priority}</td></tr>
                  </table>
                </div>
                <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">Sent by Email Reminder App</p>
              </div>
            `,
          }),
        });

        if (emailRes.ok) {
          const resData = await emailRes.json();
          sentCount++;
          await supabase.from("reminder_recipients").update({
            status: "sent",
            sent_at: new Date().toISOString(),
            provider_message_id: resData.id || null,
            attempt_count: recipient.attempt_count + 1,
            error_message: null,
          }).eq("id", recipient.id);
          await supabase.from("delivery_logs").insert({
            reminder_id: reminder_id,
            owner_id: reminder.user_id,
            guest_id: reminder.guest_id,
            recipient_email: recipient.email,
            status: "sent",
            provider_message_id: resData.id || null,
          });
        } else {
          const errBody = await emailRes.text();
          failedCount++;
          await supabase.from("reminder_recipients").update({
            status: "failed",
            error_message: errBody.slice(0, 500),
            attempt_count: recipient.attempt_count + 1,
          }).eq("id", recipient.id);
          await supabase.from("delivery_logs").insert({
            reminder_id: reminder_id,
            owner_id: reminder.user_id,
            guest_id: reminder.guest_id,
            recipient_email: recipient.email,
            status: "failed",
            error_message: errBody.slice(0, 500),
          });
        }
      } catch (e) {
        failedCount++;
        await supabase.from("reminder_recipients").update({
          status: "failed",
          error_message: String(e).slice(0, 500),
          attempt_count: recipient.attempt_count + 1,
        }).eq("id", recipient.id);
        await supabase.from("delivery_logs").insert({
          reminder_id: reminder_id,
          owner_id: reminder.user_id,
          guest_id: reminder.guest_id,
          recipient_email: recipient.email,
          status: "failed",
          error_message: String(e).slice(0, 500),
        });
      }
    }

    // Re-evaluate overall status
    const { data: allRecipients } = await supabase
      .from("reminder_recipients")
      .select("status")
      .eq("reminder_id", reminder_id);

    const allSent = allRecipients?.every(r => r.status === "sent");
    const allFailed = allRecipients?.every(r => r.status === "failed");
    const newOverall = allSent ? "sent" : allFailed ? "failed" : "partial_failed";

    await supabase.from("reminders").update({
      overall_status: newOverall,
      status: allSent ? "sent" : "failed",
    }).eq("id", reminder_id);

    // Audit log
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "retry_failed_recipients",
      target_type: "reminder",
      target_id: reminder_id,
      details: { sent: sentCount, failed: failedCount },
    });

    return new Response(JSON.stringify({ success: true, sent: sentCount, failed: failedCount }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
