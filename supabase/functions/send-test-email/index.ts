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

    const { email, title, message, is_guest, captcha_token } = await req.json();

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

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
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

    if (emailRes.ok) {
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else {
      const errBody = await emailRes.text();
      let readableError = errBody;
      try {
        const parsed = JSON.parse(errBody);
        readableError = parsed.message || parsed.error?.message || errBody;
      } catch {}
      return new Response(JSON.stringify({ error: readableError }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
