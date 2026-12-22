import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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
    const {
      title, message, scheduled_datetime, timezone, repeat_type, priority,
      guest_id, captcha_token,
      delivery_channels, // string[] e.g. ["email","sms"]
      email_recipients,  // string[]
      sms_recipients,    // string[] (raw phone numbers)
      goal_activity_id,  // optional idempotency key for an approved goal activity
      // Legacy fields kept for backward compat
      emails, email, channel, phone_number,
    } = body;

    // Resolve delivery channels (support legacy single-channel)
    const channels: string[] = Array.isArray(delivery_channels) && delivery_channels.length > 0
      ? delivery_channels
      : channel && channel !== "email" ? [channel] : ["email"];

    // Resolve email recipients
    const emailRecipients: string[] = [];
    if (Array.isArray(email_recipients) && email_recipients.length > 0) {
      emailRecipients.push(...email_recipients);
    } else if (Array.isArray(emails) && emails.length > 0) {
      emailRecipients.push(...emails);
    } else if (email) {
      emailRecipients.push(email);
    }

    // Resolve SMS recipients
    const smsRecipientsRaw: string[] = Array.isArray(sms_recipients) ? sms_recipients : [];
    if (!smsRecipientsRaw.length && phone_number) smsRecipientsRaw.push(phone_number);

    const hasSms = channels.includes("sms") || channels.includes("whatsapp");
    const hasEmail = channels.includes("email");

    if (!title || !scheduled_datetime) {
      return err("Missing required fields: title, scheduled_datetime", 400);
    }
    if (hasEmail && emailRecipients.length === 0) {
      return err("Email channel selected but no email recipients provided.", 400);
    }

    // Validate emails
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const e of emailRecipients) {
      if (!emailRegex.test(e.trim())) return err(`Invalid email: ${e}`, 400);
    }

    // Normalize SMS recipients
    const normalizedSmsRecipients: string[] = [];
    if (hasSms) {
      if (smsRecipientsRaw.length === 0) {
        return err("SMS channel selected but no SMS recipients provided.", 400);
      }
      for (const raw of smsRecipientsRaw) {
        const n = normalizeGhanaPhone(raw.trim());
        if (!n) return err(`Invalid phone number: ${raw}. Use 024XXXXXXX, +233XXXXXXXXX, or 233XXXXXXXXX.`, 400);
        normalizedSmsRecipients.push(n);
      }
    }

    // Auth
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
        const { data: subRow } = await supabase
          .from("subscriptions").select("status, plan").eq("user_id", userId).maybeSingle();
        if (subRow?.status === "active" && subRow?.plan === "premium") {
          planType = "premium";
        } else {
          const { data: planRow } = await supabase
            .from("user_plans").select("plan").eq("user_id", userId).maybeSingle();
          planType = planRow?.plan === "premium" ? "premium" : "free";
        }
      }
    }

    // Goal activities can only create reminders for their authenticated owner and
    // only after the parent plan has been approved. Repeated requests return the
    // existing reminder instead of creating duplicates.
    let goalActivityId: string | null = null;
    if (goal_activity_id) {
      if (!userId || typeof goal_activity_id !== "string") {
        return err("Goal activity reminders require an authenticated account.", 401);
      }
      goalActivityId = goal_activity_id;
      const { data: activity, error: activityError } = await supabase
        .from("goal_activities")
        .select("id, plan_id, reminder_id")
        .eq("id", goalActivityId)
        .eq("user_id", userId)
        .maybeSingle();
      if (activityError) throw activityError;
      if (!activity) return err("Goal activity not found.", 404);

      const { data: plan, error: planError } = await supabase
        .from("goal_plans")
        .select("status")
        .eq("id", activity.plan_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (planError) throw planError;
      if (plan?.status !== "approved" && plan?.status !== "active") {
        return err("Approve the goal plan before scheduling its activities.", 403);
      }

      let existingReminder = null;
      if (activity.reminder_id) {
        const { data } = await supabase.from("reminders").select("*")
          .eq("id", activity.reminder_id).eq("user_id", userId).maybeSingle();
        existingReminder = data;
      }
      if (!existingReminder) {
        const { data } = await supabase.from("reminders").select("*")
          .eq("goal_activity_id", goalActivityId).eq("user_id", userId).maybeSingle();
        existingReminder = data;
      }
      if (existingReminder) {
        await supabase.from("goal_activities").update({
          reminder_id: existingReminder.id, status: "approved",
        }).eq("id", goalActivityId).eq("user_id", userId);
        return new Response(JSON.stringify({
          success: true, reminder: existingReminder, already_exists: true,
          message: "This goal activity already has a reminder.",
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    const limits = PLAN_LIMITS[planType];

    // --- ENFORCE PLAN LIMITS ---

    // SMS channel gating
    if (hasSms && !limits.allowSms) {
      if (isGuest) return err("Create an account to unlock SMS & WhatsApp reminders.", 403);
      return err("Upgrade to Premium to unlock SMS & WhatsApp reminders.", 403);
    }

    // Recurring restrictions
    if (repeat_type && repeat_type !== "none" && !limits.allowRecurring) {
      return err("Recurring reminders require an account. Sign up to unlock this feature.", 403);
    }

    // Recipient limits (apply to email recipients)
    if (hasEmail && emailRecipients.length > limits.maxRecipients) {
      if (isGuest) return err(`Guests can send to max ${limits.maxRecipients} recipient. Sign up for more.`, 403);
      return err(`Your plan allows max ${limits.maxRecipients} email recipients. Upgrade to Premium for unlimited.`, 403);
    }

    // SMS cost estimation
    let smsCharCount: number | null = null;
    let smsSegments: number | null = null;
    let smsEstimatedCredits: number | null = null;
    if (hasSms) {
      const brandingLine = planType !== "premium" ? "RemGH Reminder:\n" : "";
      const preview = `${brandingLine}${title ? title + "\n" : ""}${message || ""}\nTime: (scheduled time)`;
      smsCharCount = preview.length;
      smsSegments = Math.ceil(smsCharCount / 120) || 1;
      smsEstimatedCredits = smsSegments * normalizedSmsRecipients.length;
    }

    // Guest captcha + limits
    if (isGuest) {
      if (!captcha_token) return err("Captcha verification required for guests.", 400);

      const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
      if (turnstileSecret) {
        const cfRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ secret: turnstileSecret, response: captcha_token }),
        });
        const cfData = await cfRes.json();
        if (!cfData.success) return err("Captcha verification failed. Please try again.", 400);
      }

      if (!guest_id) return err("Guest ID is required.", 400);

      const today = new Date(); today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);

      const { count: dailyCount } = await supabase
        .from("reminders").select("*", { count: "exact", head: true })
        .eq("guest_id", guest_id)
        .gte("created_at", today.toISOString()).lt("created_at", tomorrow.toISOString());
      if ((dailyCount ?? 0) >= limits.maxDaily) return err(`Daily limit reached (${limits.maxDaily} reminders/day for guests). Sign up for more!`, 429);

      const { count: activeCount } = await supabase
        .from("reminders").select("*", { count: "exact", head: true })
        .eq("guest_id", guest_id).in("overall_status", ["scheduled", "pending_approval"]);
      if ((activeCount ?? 0) >= limits.maxActive) return err(`Active reminders limit reached (max ${limits.maxActive} for guests). Sign up for unlimited!`, 429);
    }

    // Free plan daily limit
    if (planType === "free" && userId) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
      const { count: dailyCount } = await supabase
        .from("reminders").select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", today.toISOString()).lt("created_at", tomorrow.toISOString());
      if ((dailyCount ?? 0) >= limits.maxDaily) return err(`Daily limit reached (${limits.maxDaily} reminders/day on free plan). Upgrade to Premium for unlimited!`, 429);
    }

    // Determine initial status: email-only goes straight to scheduled, SMS needs approval
    const initialStatus = hasSms ? "pending_approval" : "scheduled";

    // Insert reminder
    const { data, error } = await supabase.from("reminders").insert({
      user_id: userId,
      goal_activity_id: goalActivityId,
      guest_id: isGuest ? guest_id : null,
      is_guest: isGuest,
      title,
      message: message || "",
      email: emailRecipients[0] || "",
      scheduled_datetime,
      timezone: timezone || "Africa/Accra",
      repeat_type: repeat_type || "none",
      priority: priority || "normal",
      overall_status: initialStatus,
      status: initialStatus,
      channel: channels[0] || "email",
      delivery_channels: channels,
      email_recipients: hasEmail ? emailRecipients : null,
      sms_recipients: hasSms ? normalizedSmsRecipients : null,
      phone_number: normalizedSmsRecipients[0] || null,
      sms_char_count: smsCharCount,
      sms_segments: smsSegments,
      sms_estimated_credits: smsEstimatedCredits,
    }).select().single();

    if (error) {
      // A concurrent retry may have inserted the same activity reminder first.
      if (goalActivityId && error.code === "23505") {
        const { data: existing } = await supabase.from("reminders").select("*")
          .eq("goal_activity_id", goalActivityId).eq("user_id", userId).maybeSingle();
        if (existing) {
          await supabase.from("goal_activities").update({
            reminder_id: existing.id, status: "approved",
          }).eq("id", goalActivityId).eq("user_id", userId);
          return new Response(JSON.stringify({ success: true, reminder: existing, already_exists: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
      throw error;
    }

    if (goalActivityId) {
      const { error: linkError } = await supabase.from("goal_activities").update({
        reminder_id: data.id, status: "approved",
      }).eq("id", goalActivityId).eq("user_id", userId);
      if (linkError) throw linkError;
    }

    // Insert email recipient rows
    if (hasEmail && emailRecipients.length > 0) {
      const recipientRows = emailRecipients.map((e) => ({
        reminder_id: data.id,
        email: e.trim(),
        status: "pending",
      }));
      const { error: recErr } = await supabase.from("reminder_recipients").insert(recipientRows);
      if (recErr) throw recErr;
    }

    const successMessage = hasSms
      ? "Submitted for approval. SMS credits will be deducted only after approval and successful sending."
      : "Reminder scheduled successfully.";

    return new Response(JSON.stringify({ success: true, reminder: data, message: successMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
