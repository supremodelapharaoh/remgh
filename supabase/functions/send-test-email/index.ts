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
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL");

    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!fromEmail) {
      return new Response(JSON.stringify({ error: "FROM_EMAIL not configured. Please set FROM_EMAIL to a verified Resend sender address." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { emails, email, title, message, is_guest, captcha_token } = await req.json();

    // Support both single and multiple emails
    const recipientEmails: string[] = [];
    if (emails && Array.isArray(emails) && emails.length > 0) {
      recipientEmails.push(...emails);
    } else if (email) {
      recipientEmails.push(email);
    }

    if (recipientEmails.length === 0) {
      return new Response(JSON.stringify({ error: "At least one email is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify captcha for guests
    if (is_guest) {
      if (!captcha_token) {
        return new Response(JSON.stringify({ error: "Captcha verification required for guests." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
      if (turnstileSecret) {
        const cfRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ secret: turnstileSecret, response: captcha_token }),
        });
        const cfData = await cfRes.json();
        if (!cfData.success) {
          return new Response(JSON.stringify({ error: "Captcha verification failed. Please try again." }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // Send individual emails to each recipient (privacy)
    const results = [];
    for (const recipientEmail of recipientEmails) {
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipientEmail],
          subject: `[Test] Reminder: ${title || "Test"}`,
          html: `
            <div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
              <div style="text-align: center; margin-bottom: 24px;">
                <span style="font-size: 36px;">🧪</span>
              </div>
              <p style="color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; text-align: center; margin: 0 0 8px;">Test Email</p>
              <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">${title || "Test Reminder"}</h1>
              <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0; text-align: center;">
                ${message || "This is a test email from Email Reminder."}
              </p>
              <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">Sent by Email Reminder App</p>
            </div>
          `,
        }),
      });

      // Log delivery
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

      if (emailRes.ok) {
        const resData = await emailRes.json();
        results.push({ email: recipientEmail, status: "sent" });
        if (supabaseUrl && serviceKey) {
          const db = createClient(supabaseUrl, serviceKey);
          await db.from("delivery_logs").insert({
            recipient_email: recipientEmail,
            status: "sent",
            provider_message_id: resData.id || null,
          });
        }
      } else {
        const errBody = await emailRes.text();
        let readableError = errBody;
        try {
          const parsed = JSON.parse(errBody);
          readableError = parsed.message || parsed.error?.message || errBody;
        } catch {}
        results.push({ email: recipientEmail, status: "failed", error: readableError });
        if (supabaseUrl && serviceKey) {
          const db = createClient(supabaseUrl, serviceKey);
          await db.from("delivery_logs").insert({
            recipient_email: recipientEmail,
            status: "failed",
            error_message: readableError.slice(0, 500),
          });
        }
      }
    }

    const allSent = results.every(r => r.status === "sent");
    const allFailed = results.every(r => r.status === "failed");

    return new Response(JSON.stringify({
      success: allSent,
      partial: !allSent && !allFailed,
      results,
    }), {
      status: allFailed ? 400 : 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
