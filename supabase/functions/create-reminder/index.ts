import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Plan limits (server-side source of truth)
const PLAN_LIMITS = {
  guest: { maxDaily: 2, maxActive: 5, maxRecipients: 1, allowRecurring: false, allowSms: false },
  free: { maxDaily: 10, maxActive: Infinity, maxRecipients: 3, allowRecurring: true, allowSms: false },
  premium: { maxDaily: Infinity, maxActive: Infinity, maxRecipients: Infinity, allowRecurring: true, allowSms: true },
};

function normalizeGhanaPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "");
  if (/^0\d{9}$/.test(digits)) return "233" + digits.slice(1);
  if (/^233\d{9}$/.test(digits)) return digits;
  if (/^\+233\d{9}$/.test(digits)) return digits.slice(1);
  return null;
}

function err(msg: string, status: number) {
  return new Response(JSON.stringify({ error: msg }), {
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
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const { title, message, emails, email, scheduled_datetime, timezone, repeat_type, priority, guest_id, captcha_token, channel, phone_number } = body;

    // Support both single email and multiple emails
    const recipientEmails: string[] = [];
    if (emails && Array.isArray(emails) && emails.length > 0) {
      recipientEmails.push(...emails);
    } else if (email) {
      recipientEmails.push(email);
    }

    if (!title || recipientEmails.length === 0 || !scheduled_datetime) {
      return err("Missing required fields: title, email(s), scheduled_datetime", 400);
    }

    // Validate all emails
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const e of recipientEmails) {
      if (!emailRegex.test(e.trim())) {
        return err(`Invalid email: ${e}`, 400);
      }
    }

    // Check auth
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    let isGuest = true;
    let planType: "guest" | "free" | "premium" = "guest";

    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
      const userClient = createClient(supabaseUrl, anonKey);
      const { data: { user } } = await userClient.auth.getUser(token);
      if (user) {
        userId = user.id;
        isGuest = false;

        // Get plan — check subscriptions first, fall back to user_plans
        const { data: subRow } = await supabase
          .from("subscriptions")
          .select("status, plan")
          .eq("user_id", userId)
          .maybeSingle();
        if (subRow?.status === "active" && subRow?.plan === "premium") {
          planType = "premium";
        } else {
          const { data: planRow } = await supabase
            .from("user_plans")
            .select("plan")
            .eq("user_id", userId)
            .maybeSingle();
          planType = planRow?.plan === "premium" ? "premium" : "free";
        }
      }
    }

    const limits = PLAN_LIMITS[planType];
    const selectedChannel = channel || "email";

    // --- ENFORCE PLAN LIMITS ---

    // 1. Channel restrictions
    if (selectedChannel !== "email" && !limits.allowSms) {
      if (isGuest) {
        return err("Create an account to unlock SMS & WhatsApp reminders.", 403);
      }
      return err("Upgrade to Premium to unlock SMS & WhatsApp reminders.", 403);
    }

    // 2. Recurring restrictions
    if (repeat_type && repeat_type !== "none" && !limits.allowRecurring) {
      return err("Recurring reminders require an account. Sign up to unlock this feature.", 403);
    }

    // 3. Recipient limit
    if (recipientEmails.length > limits.maxRecipients) {
      if (isGuest) {
        return err(`Guests can send to max ${limits.maxRecipients} recipient. Sign up for more.`, 403);
      }
      return err(`Your plan allows max ${limits.maxRecipients} recipients per reminder. Upgrade to Premium for unlimited.`, 403);
    }

    // 4. For authenticated users, verify profile has phone_number for SMS channels
    if (!isGuest && userId && selectedChannel !== "email") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("phone_number")
        .eq("id", userId)
        .maybeSingle();

      const hasPhone = profile?.phone_number && !profile.phone_number.startsWith("unknown_");
      if (!hasPhone) {
        return err("Add a phone number to your profile to continue.", 400);
      }
    }

    // 5. Phone number validation for SMS/WhatsApp
    let normalizedPhone: string | null = null;
    if (selectedChannel !== "email") {
      if (!phone_number) {
        return err("Phone number is required for SMS/WhatsApp reminders.", 400);
      }
      normalizedPhone = normalizeGhanaPhone(phone_number);
      if (!normalizedPhone) {
        return err("Invalid phone number format. Use 024XXXXXXX, +233XXXXXXXXX, or 233XXXXXXXXX.", 400);
      }
    } else if (phone_number) {
      normalizedPhone = normalizeGhanaPhone(phone_number);
    }

    // Guest: verify captcha + enforce limits
    if (isGuest) {
      if (!captcha_token) {
        return err("Captcha verification required for guests.", 400);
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
          return err("Captcha verification failed. Please try again.", 400);
        }
      }

      if (!guest_id) {
        return err("Guest ID is required.", 400);
      }

      // 6. Daily limit for guests
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const { count: dailyCount, error: countErr } = await supabase
        .from("reminders")
        .select("*", { count: "exact", head: true })
        .eq("guest_id", guest_id)
        .gte("created_at", today.toISOString())
        .lt("created_at", tomorrow.toISOString());

      if (countErr) throw countErr;

      if ((dailyCount ?? 0) >= limits.maxDaily) {
        return err(`Daily limit reached (${limits.maxDaily} reminders/day for guests). Sign up for more!`, 429);
      }

      // 7. Active reminders limit for guests
      const { count: activeCount } = await supabase
        .from("reminders")
        .select("*", { count: "exact", head: true })
        .eq("guest_id", guest_id)
        .in("overall_status", ["scheduled"]);

      if ((activeCount ?? 0) >= limits.maxActive) {
        return err(`Active reminders limit reached (max ${limits.maxActive} for guests). Sign up for unlimited!`, 429);
      }
    }

    // Free plan daily limit
    if (planType === "free" && userId) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const { count: dailyCount } = await supabase
        .from("reminders")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", today.toISOString())
        .lt("created_at", tomorrow.toISOString());

      if ((dailyCount ?? 0) >= limits.maxDaily) {
        return err(`Daily limit reached (${limits.maxDaily} reminders/day on free plan). Upgrade to Premium for unlimited!`, 429);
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
