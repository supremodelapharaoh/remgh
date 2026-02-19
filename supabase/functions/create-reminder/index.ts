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
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const { title, message, emails, email, scheduled_datetime, timezone, repeat_type, priority, guest_id, captcha_token, channel, phone_number } = body;

    // Support both single email (backward compat) and multiple emails
    const recipientEmails: string[] = [];
    if (emails && Array.isArray(emails) && emails.length > 0) {
      recipientEmails.push(...emails);
    } else if (email) {
      recipientEmails.push(email);
    }

    if (!title || recipientEmails.length === 0 || !scheduled_datetime) {
      return new Response(JSON.stringify({ error: "Missing required fields: title, email(s), scheduled_datetime" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate all emails
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const e of recipientEmails) {
      if (!emailRegex.test(e.trim())) {
        return new Response(JSON.stringify({ error: `Invalid email: ${e}` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Check auth
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    let isGuest = true;

    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
      const userClient = createClient(supabaseUrl, anonKey);
      const { data: { user } } = await userClient.auth.getUser(token);
      if (user) {
        userId = user.id;
        isGuest = false;
      }
    }

    const selectedChannel = channel || "email";

    // Normalize phone number helper
    function normalizeGhanaPhone(raw: string): string | null {
      const digits = raw.replace(/[\s\-()]/g, "");
      if (/^0\d{9}$/.test(digits)) return "233" + digits.slice(1);
      if (/^233\d{9}$/.test(digits)) return digits;
      if (/^\+233\d{9}$/.test(digits)) return digits.slice(1);
      return null;
    }

    // For authenticated users, verify profile has phone_number
    if (!isGuest && userId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("phone_number")
        .eq("id", userId)
        .maybeSingle();

      const hasPhone = profile?.phone_number && !profile.phone_number.startsWith("unknown_");

      // SMS/WhatsApp channels always require a phone on profile
      if (selectedChannel !== "email" && !hasPhone) {
        return new Response(JSON.stringify({ error: "Add a phone number to your profile to continue." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Channel gating: non-email channels require auth + paid plan
    if (selectedChannel !== "email") {
      if (isGuest) {
        return new Response(JSON.stringify({ error: "SMS and WhatsApp reminders require an account." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Check paid plan
      const { data: planRow } = await supabase
        .from("user_plans")
        .select("plan")
        .eq("user_id", userId!)
        .maybeSingle();

      if (!planRow || planRow.plan !== "paid") {
        return new Response(JSON.stringify({ error: "SMS and WhatsApp reminders require a paid plan. Please upgrade." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!phone_number) {
        return new Response(JSON.stringify({ error: "Phone number is required for SMS/WhatsApp reminders." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Normalize phone_number if provided
    let normalizedPhone = phone_number ? normalizeGhanaPhone(phone_number) : null;
    if (phone_number && !normalizedPhone) {
      return new Response(JSON.stringify({ error: "Invalid phone number format. Use 024XXXXXXX, +233XXXXXXXXX, or 233XXXXXXXXX." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Guest: verify captcha + enforce daily limit
    if (isGuest) {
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

      if (!guest_id) {
        return new Response(JSON.stringify({ error: "Guest ID is required." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Enforce max 2 reminders per calendar day
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const { count, error: countErr } = await supabase
        .from("reminders")
        .select("*", { count: "exact", head: true })
        .eq("guest_id", guest_id)
        .gte("created_at", today.toISOString())
        .lt("created_at", tomorrow.toISOString());

      if (countErr) throw countErr;

      if ((count ?? 0) >= 2) {
        return new Response(JSON.stringify({
          error: "Daily limit reached (2 reminders/day for guests). Sign up for unlimited reminders!",
        }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Insert reminder
    const { data, error } = await supabase.from("reminders").insert({
      user_id: userId,
      guest_id: isGuest ? guest_id : null,
      is_guest: isGuest,
      title,
      message: message || "",
      email: recipientEmails[0],
      scheduled_datetime,
      timezone: timezone || "Africa/Accra",
      repeat_type: repeat_type || "none",
      priority: priority || "normal",
      overall_status: "scheduled",
      channel: selectedChannel,
      phone_number: normalizedPhone || null,
    }).select().single();

    if (error) throw error;

    // Insert recipient rows
    const recipientRows = recipientEmails.map((e) => ({
      reminder_id: data.id,
      email: e.trim(),
      status: "pending",
    }));

    const { error: recErr } = await supabase.from("reminder_recipients").insert(recipientRows);
    if (recErr) throw recErr;

    return new Response(JSON.stringify({ success: true, reminder: data }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
