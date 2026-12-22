import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Supabase environment is incomplete" }, 500);
    }

    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token || token === authHeader) return json({ error: "Not authenticated" }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

    const body = await req.json().catch(() => ({}));
    const featureKey = typeof body.feature_key === "string" ? body.feature_key.trim() : "";
    const markFirstUse = body.mark_first_use === true;
    const consumeUsage = body.consume_usage === true;
    if (!/^[a-z][a-z0-9_.-]{1,99}$/.test(featureKey)) {
      return json({ error: "A valid feature_key is required" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const userId = authData.user.id;

    const { data: policy, error: policyError } = await admin
      .from("feature_access_policies")
      .select("*")
      .eq("feature_key", featureKey)
      .maybeSingle();
    if (policyError) throw policyError;
    if (!policy) return json({ allowed: false, reason: "feature_not_configured" });

    const [{ data: subscription, error: subscriptionError }, { data: userPlan, error: planError }] = await Promise.all([
      admin.from("subscriptions").select("status, plan").eq("user_id", userId).maybeSingle(),
      admin.from("user_plans").select("plan").eq("user_id", userId).maybeSingle(),
    ]);
    if (subscriptionError) throw subscriptionError;
    if (planError) throw planError;

    // Match current RemGH plan resolution: active Premium subscription first,
    // then the existing user_plans fallback (including admin-assigned plans).
    const tier = subscription?.status === "active" && subscription?.plan === "premium"
      ? "premium"
      : userPlan?.plan === "premium" ? "premium" : "free";

    const maxGoalDurationDays = featureKey === "ai.goal_planning"
      ? (policy[tier + "_max_goal_duration_days"] as number | null)
      : null;

    if (!policy.feature_enabled) {
      return json({
        allowed: false, reason: "feature_disabled", tier,
        max_goal_duration_days: maxGoalDurationDays,
        upgrade_message: policy.upgrade_message, policy,
      });
    }
    if (!policy[tier + "_enabled"]) {
      return json({
        allowed: false,
        reason: "tier_not_enabled",
        tier,
        max_goal_duration_days: maxGoalDurationDays,
        locked_screen_behavior: policy.locked_screen_behavior,
        upgrade_message: policy.upgrade_message,
      });
    }

    const configuredDurationDays = policy[tier + "_duration_days"] as number | null;
    // RemGH policy convention: zero or blank means unlimited duration.
    const durationDays = configuredDurationDays !== null && configuredDurationDays > 0 ? configuredDurationDays : null;
    const usageLimit = policy[tier + "_usage_limit"] as number | null;
    let access: Record<string, any> | null = null;

    const shouldCreateWindow =
      (policy.duration_start_mode === "registration" && durationDays !== null) ||
      ((markFirstUse || consumeUsage));

    if (shouldCreateWindow) {
      const { data: existing, error: existingError } = await admin
        .from("user_feature_access")
        .select("*")
        .eq("user_id", userId)
        .eq("feature_key", featureKey)
        .eq("tier", tier)
        .maybeSingle();
      if (existingError) throw existingError;
      access = existing;

      if (access && (markFirstUse || consumeUsage) && !access.first_used_at) {
        const firstUseAt = new Date().toISOString();
        const { data: updatedAccess, error: firstUseError } = await admin
          .from("user_feature_access")
          .update({ first_used_at: firstUseAt, updated_at: firstUseAt })
          .eq("user_id", userId)
          .eq("feature_key", featureKey)
          .eq("tier", tier)
          .select("*")
          .single();
        if (firstUseError) throw firstUseError;
        access = updatedAccess;
      }

      if (!access) {
        const firstUseAt = markFirstUse || consumeUsage ? new Date().toISOString() : null;
        const startAt = policy.duration_start_mode === "registration" && durationDays !== null
          ? authData.user.created_at
          : firstUseAt ?? new Date().toISOString();
        const expiresAt = durationDays === null ? null : addDays(startAt, durationDays);

        const { error: insertError } = await admin
          .from("user_feature_access")
          .upsert({
            user_id: userId,
            feature_key: featureKey,
            tier,
            first_used_at: firstUseAt,
            starts_at: startAt,
            expires_at: expiresAt,
          }, { onConflict: "user_id,feature_key,tier", ignoreDuplicates: true });
        if (insertError) throw insertError;

        const { data: created, error: createdError } = await admin
          .from("user_feature_access")
          .select("*")
          .eq("user_id", userId)
          .eq("feature_key", featureKey)
          .eq("tier", tier)
          .single();
        if (createdError) throw createdError;
        access = created;
      }
    } else if (durationDays !== null || usageLimit !== null) {
      const { data: existing, error: existingError } = await admin
        .from("user_feature_access")
        .select("*")
        .eq("user_id", userId)
        .eq("feature_key", featureKey)
        .eq("tier", tier)
        .maybeSingle();
      if (existingError) throw existingError;
      access = existing;
    }

    if (access?.expires_at && new Date(access.expires_at).getTime() <= Date.now()) {
      return json({
        allowed: false,
        reason: "expired",
        tier,
        expires_at: access.expires_at,
        can_view_history: true,
        expiry_behavior: policy.expiry_behavior,
        locked_screen_behavior: policy.locked_screen_behavior,
        upgrade_message: policy.upgrade_message,
      });
    }

    const currentUsage = Number(access?.usage_count ?? 0);
    if (usageLimit !== null && currentUsage >= usageLimit) {
      return json({
        allowed: false,
        reason: "usage_limit_reached",
        tier,
        usage_limit: usageLimit,
        usage_count: currentUsage,
        can_view_history: true,
        locked_screen_behavior: policy.locked_screen_behavior,
        upgrade_message: policy.upgrade_message,
      });
    }

    let usageCount = currentUsage;
    if (consumeUsage) {
      const { data: consumed, error: consumeError } = await admin.rpc("consume_feature_usage", {
        p_user_id: userId,
        p_feature_key: featureKey,
        p_tier: tier,
        p_usage_limit: usageLimit,
      });
      if (consumeError) throw consumeError;
      const result = Array.isArray(consumed) ? consumed[0] : consumed;
      if (!result?.allowed) {
        return json({
          allowed: false,
          reason: "usage_limit_reached",
          tier,
          usage_limit: usageLimit,
          usage_count: Number(result?.usage_count ?? currentUsage),
          can_view_history: true,
          locked_screen_behavior: policy.locked_screen_behavior,
          upgrade_message: policy.upgrade_message,
        });
      }
      usageCount = Number(result.usage_count);
    }

    return json({
      allowed: true,
      tier,
      feature_key: featureKey,
      max_goal_duration_days: maxGoalDurationDays,
      expires_at: access?.expires_at ?? null,
      usage_limit: usageLimit,
      usage_count: usageCount,
      remaining_uses: usageLimit === null ? null : Math.max(0, usageLimit - usageCount),
      policy: {
        expiry_behavior: policy.expiry_behavior,
        locked_screen_behavior: policy.locked_screen_behavior,
        upgrade_message: policy.upgrade_message,
        max_goal_duration_days: maxGoalDurationDays,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, 500);
  }
});
