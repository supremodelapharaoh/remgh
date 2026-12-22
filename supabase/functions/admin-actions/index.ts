import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function requireAdmin(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!authHeader) throw new Error("Not authenticated");

  const token = authHeader.replace(/^Bearer\s+/i, "");
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await userClient.auth.getUser(token);
  if (error || !user) throw new Error("Not authenticated");

  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: role } = await adminClient
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();

  if (!role) throw new Error("Forbidden: admin role required");
  return { user, adminClient };
}

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function auditLog(adminClient: any, actorId: string, action: string, target: string | null, metadata?: any) {
  await adminClient.from("audit_logs").insert({
    actor_user_id: actorId,
    action,
    target,
    metadata: metadata ?? null,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, ...params } = await req.json();
    const { user, adminClient } = await requireAdmin(req);

    switch (action) {
      // ── Feature entitlement policies ──
      case "list_feature_policies": {
        const { data, error } = await adminClient
          .from("feature_access_policies")
          .select("*")
          .order("display_name", { ascending: true });
        if (error) throw error;
        return json({ policies: data ?? [] });
      }

      case "list_feature_policy_audit": {
        const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 200);
        const { data, error } = await adminClient
          .from("feature_access_audit")
          .select("id, actor_user_id, feature_key, action, old_policy, new_policy, created_at")
          .order("created_at", { ascending: false })
          .limit(limit);
        if (error) throw error;
        return json({ audit: data ?? [] });
      }

      case "update_feature_policy": {
        const { feature_key, ...requested } = params;
        if (typeof feature_key !== "string" || !feature_key.trim()) {
          throw new Error("feature_key is required");
        }

        const allowedFields = [
          "display_name", "description", "feature_enabled",
          "free_enabled", "premium_enabled",
          "free_duration_days", "premium_duration_days",
          "free_usage_limit", "premium_usage_limit",
          "free_max_goal_duration_days", "premium_max_goal_duration_days",
          "duration_start_mode", "expiry_behavior",
          "locked_screen_behavior", "upgrade_message",
        ];
        const updates: Record<string, unknown> = {};
        for (const field of allowedFields) {
          if (Object.prototype.hasOwnProperty.call(requested, field)) {
            updates[field] = requested[field];
          }
        }
        if (Object.keys(updates).length === 0) throw new Error("No supported policy fields supplied");

        for (const field of ["feature_enabled", "free_enabled", "premium_enabled"]) {
          if (field in updates && typeof updates[field] !== "boolean") {
            throw new Error(`${field} must be a boolean`);
          }
        }
        for (const field of ["free_duration_days", "premium_duration_days", "free_usage_limit", "premium_usage_limit", "free_max_goal_duration_days", "premium_max_goal_duration_days"]) {
          const value = updates[field];
          if (field in updates && value !== null && (!Number.isInteger(value) || Number(value) < 0)) {
            throw new Error(`${field} must be a non-negative integer or null`);
          }
        }
        if ("duration_start_mode" in updates && !["first_use", "registration"].includes(String(updates.duration_start_mode))) {
          throw new Error("Invalid duration_start_mode");
        }
        if ("expiry_behavior" in updates && !["block_new_generation", "read_only"].includes(String(updates.expiry_behavior))) {
          throw new Error("Invalid expiry_behavior");
        }
        if ("locked_screen_behavior" in updates && !["show_upgrade", "hide_feature"].includes(String(updates.locked_screen_behavior))) {
          throw new Error("Invalid locked_screen_behavior");
        }

        const { data: oldPolicy, error: readError } = await adminClient
          .from("feature_access_policies")
          .select("*")
          .eq("feature_key", feature_key)
          .single();
        if (readError || !oldPolicy) throw new Error("Feature policy not found");

        const { data: newPolicy, error: updateError } = await adminClient
          .from("feature_access_policies")
          .update({ ...updates, updated_at: new Date().toISOString(), updated_by: user.id })
          .eq("feature_key", feature_key)
          .select("*")
          .single();
        if (updateError) throw updateError;

        const { error: auditError } = await adminClient.from("feature_access_audit").insert({
          actor_user_id: user.id,
          feature_key,
          action: "policy_updated",
          old_policy: oldPolicy,
          new_policy: newPolicy,
        });
        if (auditError) throw auditError;
        await auditLog(adminClient, user.id, "update_feature_policy", feature_key, { changed_fields: Object.keys(updates) });
        return json({ success: true, policy: newPolicy });
      }

      // ── Lovable AI Gateway administration ──
      case "get_ai_gateway_settings": {
        const { data, error } = await adminClient
          .from("ai_gateway_settings")
          .select("*")
          .eq("id", true)
          .single();
        if (error) throw error;
        return json({ settings: data });
      }

      case "update_ai_gateway_settings": {
        // Lovable AI is the only supported runtime service. Keep the underlying
        // model choice server-side; administrators only control safety limits.
        const MANAGED_MODEL = "google/gemini-3.1-flash-lite";
        const { enabled, max_output_tokens, max_input_characters,
          max_requests_per_user_month, max_requests_per_user_day, max_requests_global_day } = params;
        if (typeof enabled !== "boolean") throw new Error("enabled must be a boolean");
        const integerFields: Record<string, number> = {
          max_output_tokens, max_input_characters, max_requests_per_user_month,
          max_requests_per_user_day, max_requests_global_day,
        };
        const bounds: Record<string, [number, number]> = {
          max_output_tokens: [128, 8192],
          max_input_characters: [500, 100000],
          max_requests_per_user_month: [0, 100000],
          max_requests_per_user_day: [0, 10000],
          max_requests_global_day: [0, 1000000],
        };
        for (const [field, value] of Object.entries(integerFields)) {
          const [min, max] = bounds[field];
          if (!Number.isInteger(value) || value < min || value > max) {
            throw new Error(`${field} must be an integer between ${min} and ${max}`);
          }
        }
        const { data: oldSettings, error: readError } = await adminClient
          .from("ai_gateway_settings").select("*").eq("id", true).single();
        if (readError) throw readError;
        const { data, error } = await adminClient.from("ai_gateway_settings").update({
          enabled, default_model: MANAGED_MODEL, ...integerFields,
          updated_at: new Date().toISOString(), updated_by: user.id,
        }).eq("id", true).select("*").single();
        if (error) throw error;
        await auditLog(adminClient, user.id, "update_ai_gateway_settings", "ai_gateway_settings", {
          enabled, service: "lovable_ai", changed_fields: Object.keys(integerFields),
          previous_enabled: oldSettings.enabled,
        });
        return json({ success: true, settings: data });
      }

      case "list_ai_usage": {
        const limit = Math.min(Math.max(Number(params.limit) || 100, 1), 500);
        const { data, error } = await adminClient
          .from("ai_usage_ledger")
          .select("id, user_id, feature_key, prompt_key, prompt_version, model, status, input_tokens, output_tokens, latency_ms, error_code, created_at, completed_at")
          .order("created_at", { ascending: false })
          .limit(limit);
        if (error) throw error;
        const { count, error: countError } = await adminClient
          .from("ai_usage_ledger").select("id", { count: "exact", head: true });
        if (countError) throw countError;
        return json({ usage: data ?? [], total_requests: count ?? 0 });
      }

      case "list_ai_prompts": {
        const { data, error } = await adminClient
          .from("ai_prompt_templates")
          .select("prompt_key, feature_key, display_name, system_prompt, version, enabled, updated_at")
          .order("display_name", { ascending: true });
        if (error) throw error;
        return json({ prompts: data ?? [] });
      }

      case "update_ai_prompt": {
        const { prompt_key, system_prompt, enabled } = params;
        if (typeof prompt_key !== "string" || !prompt_key.trim()) throw new Error("prompt_key is required");
        if (typeof system_prompt !== "string" || system_prompt.trim().length < 20 || system_prompt.length > 12000) {
          throw new Error("system_prompt must contain 20 to 12000 characters");
        }
        if (typeof enabled !== "boolean") throw new Error("enabled must be a boolean");
        const { data: oldPrompt, error: readError } = await adminClient
          .from("ai_prompt_templates").select("*").eq("prompt_key", prompt_key).single();
        if (readError || !oldPrompt) throw new Error("AI prompt not found");
        const { data, error } = await adminClient.from("ai_prompt_templates").update({
          system_prompt, enabled, version: oldPrompt.version + 1,
          updated_at: new Date().toISOString(), updated_by: user.id,
        }).eq("prompt_key", prompt_key).select("prompt_key, feature_key, display_name, version, enabled, updated_at").single();
        if (error) throw error;
        await auditLog(adminClient, user.id, "update_ai_prompt", prompt_key, {
          previous_version: oldPrompt.version, new_version: data.version, enabled,
        });
        return json({ success: true, prompt: data });
      }

      // ── Dashboard KPIs ──
      case "dashboard_stats": {
        const { data: reminders } = await adminClient.from("reminders").select("status, is_guest, created_at");
        const total = reminders?.length ?? 0;
        const sent = reminders?.filter((r: any) => r.status === "sent").length ?? 0;
        const failed = reminders?.filter((r: any) => r.status === "failed").length ?? 0;
        const scheduled = reminders?.filter((r: any) => r.status === "scheduled").length ?? 0;
        const guestCount = reminders?.filter((r: any) => r.is_guest).length ?? 0;
        const successRate = total > 0 ? Math.round((sent / total) * 100) : 0;

        const now = new Date();
        const daily: Record<string, number> = {};
        for (let i = 6; i >= 0; i--) {
          const d = new Date(now);
          d.setDate(d.getDate() - i);
          daily[d.toISOString().slice(0, 10)] = 0;
        }
        reminders?.forEach((r: any) => {
          const day = r.created_at.slice(0, 10);
          if (daily[day] !== undefined) daily[day]++;
        });
        const recentActivity = Object.entries(daily).map(([date, count]) => ({ date, count }));

        return json({ total, sent, failed, scheduled, guestCount, successRate, recentActivity });
      }

      // ── List all users with roles, plans, status ──
      case "list_users": {
        const { data: { users }, error } = await adminClient.auth.admin.listUsers({ perPage: 500 });
        if (error) throw error;

        const { data: roles } = await adminClient.from("user_roles").select("user_id, role");
        const { data: profiles } = await adminClient.from("profiles").select("id, full_name, email, phone_number");
        const { data: plans } = await adminClient.from("user_plans").select("user_id, plan");
        const { data: statuses } = await adminClient.from("user_status").select("user_id, is_disabled");

        const mapped = users.map((u: any) => {
          const profile = profiles?.find((p: any) => p.id === u.id);
          const userRoles = roles?.filter((r: any) => r.user_id === u.id).map((r: any) => r.role) ?? [];
          const userPlan = plans?.find((p: any) => p.user_id === u.id);
          const userStatus = statuses?.find((s: any) => s.user_id === u.id);
          return {
            id: u.id,
            email: u.email,
            full_name: profile?.full_name ?? null,
            phone_number: profile?.phone_number ?? null,
            roles: userRoles,
            plan: userPlan?.plan ?? "free",
            is_disabled: userStatus?.is_disabled ?? false,
            email_confirmed_at: u.email_confirmed_at,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
          };
        });
        return json({ users: mapped });
      }

      // ── Set role ──
      case "set_role": {
        const { user_id, role } = params;
        if (!user_id || !role) throw new Error("user_id and role required");
        await adminClient.from("user_roles").delete().eq("user_id", user_id);
        const { error } = await adminClient.from("user_roles").insert({ user_id, role });
        if (error) throw error;
        await auditLog(adminClient, user.id, "set_role", user_id, { role });
        return json({ success: true });
      }

      // ── Remove role ──
      case "remove_role": {
        const { user_id: uid } = params;
        if (!uid) throw new Error("user_id required");
        await adminClient.from("user_roles").delete().eq("user_id", uid);
        await auditLog(adminClient, user.id, "remove_role", uid);
        return json({ success: true });
      }

      // ── Confirm user email ──
      case "confirm_user": {
        const { user_id: cuid } = params;
        if (!cuid) throw new Error("user_id required");
        const { error } = await adminClient.auth.admin.updateUserById(cuid, {
          email_confirm: true,
        });
        if (error) throw error;
        await auditLog(adminClient, user.id, "confirm_email", cuid);
        return json({ success: true });
      }

      // ── Toggle user disabled ──
      case "toggle_user_disabled": {
        const { user_id: tuid, is_disabled } = params;
        if (!tuid || typeof is_disabled !== "boolean") throw new Error("user_id and is_disabled required");

        // Update auth user ban
        const { error: authErr } = await adminClient.auth.admin.updateUserById(tuid, {
          ban_duration: is_disabled ? "876000h" : "none", // ~100 years or unban
        });
        if (authErr) throw authErr;

        // Upsert user_status
        const { error: statusErr } = await adminClient.from("user_status").upsert({
          user_id: tuid,
          is_disabled,
          disabled_at: is_disabled ? new Date().toISOString() : null,
          disabled_by: is_disabled ? user.id : null,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
        if (statusErr) throw statusErr;

        await auditLog(adminClient, user.id, is_disabled ? "disable_user" : "enable_user", tuid);
        return json({ success: true });
      }

      // ── Send password reset ──
      case "send_password_reset": {
        const { email } = params;
        if (!email) throw new Error("email required");
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
        const anonClient = createClient(supabaseUrl, supabaseAnonKey);
        const { error } = await anonClient.auth.resetPasswordForEmail(email);
        if (error) throw error;
        await auditLog(adminClient, user.id, "send_password_reset", email);
        return json({ success: true });
      }

      // ── Set user plan ──
      case "set_plan": {
        const { user_id: puid, plan } = params;
        if (!puid || !plan) throw new Error("user_id and plan required");
        if (!["free", "premium"].includes(plan)) throw new Error("plan must be 'free' or 'premium'");
        const { error } = await adminClient.from("user_plans").upsert({
          user_id: puid,
          plan,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
        if (error) throw error;
        await auditLog(adminClient, user.id, "set_plan", puid, { plan });
        return json({ success: true });
      }

      // ── Impersonate user ──
      case "impersonate_user": {
        const { user_id: iuid } = params;
        if (!iuid) throw new Error("user_id required");

        // Prevent self-impersonation
        if (iuid === user.id) throw new Error("Cannot impersonate yourself");

        // Generate a magic link (acts as impersonation token)
        const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
          type: "magiclink",
          email: "", // will be resolved
        });

        // Instead, we'll create a signed session directly
        // Use admin API to create a session for the target user
        // We'll store impersonation state in a simple approach:
        // return user info so client can manage the session
        const { data: targetUser, error: tuErr } = await adminClient.auth.admin.getUserById(iuid);
        if (tuErr || !targetUser?.user) throw new Error("Target user not found");

        const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min

        await auditLog(adminClient, user.id, "IMPERSONATE_START", iuid, {
          target_email: targetUser.user.email,
          expires_at: expiresAt,
        });

        // Generate a magic link for the target user
        const { data: magicLink, error: mlErr } = await adminClient.auth.admin.generateLink({
          type: "magiclink",
          email: targetUser.user.email!,
        });
        if (mlErr) throw mlErr;

        return json({
          success: true,
          token_hash: magicLink.properties?.hashed_token,
          email: targetUser.user.email,
          expires_at: expiresAt,
          user_id: iuid,
        });
      }

      // ── End impersonation ──
      case "end_impersonation": {
        const { impersonated_user_id } = params;
        await auditLog(adminClient, user.id, "IMPERSONATE_END", impersonated_user_id ?? null);
        return json({ success: true });
      }

      // ── Bulk delete reminders ──
      case "bulk_delete_reminders": {
        const { ids } = params;
        if (!ids?.length) throw new Error("ids required");
        const { error } = await adminClient.from("reminders").delete().in("id", ids);
        if (error) throw error;
        await auditLog(adminClient, user.id, "bulk_delete_reminders", "reminders", { count: ids.length });
        return json({ success: true, deleted: ids.length });
      }

      // ── Update app setting ──
      case "update_setting": {
        const updates = params;
        if (!updates || Object.keys(updates).length === 0) throw new Error("settings required");
        const { error } = await adminClient
          .from("app_settings")
          .update({ ...updates, updated_at: new Date().toISOString(), updated_by: user.id })
          .eq("id", 1);
        if (error) throw error;
        await auditLog(adminClient, user.id, "update_setting", "app_settings", updates);
        return json({ success: true });
      }

      // ── Get app settings ──
      case "get_settings": {
        const { data } = await adminClient.from("app_settings").select("*").eq("id", 1).single();
        return json({ settings: data });
      }

      // ── Get audit logs ──
      case "get_audit_logs": {
        const limit = params.limit ?? 100;
        const { data } = await adminClient
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(limit);
        return json({ logs: data ?? [] });
      }

      // ── Get delivery logs ──
      case "get_delivery_logs": {
        const limit = params.limit ?? 200;
        const { data } = await adminClient
          .from("delivery_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(limit);
        return json({ logs: data ?? [] });
      }

      // ── Get recipients ──
      case "get_recipients": {
        const { reminder_id } = params;
        if (!reminder_id) throw new Error("reminder_id required");
        const { data, error } = await adminClient
          .from("reminder_recipients")
          .select("*")
          .eq("reminder_id", reminder_id)
          .order("created_at", { ascending: true });
        if (error) throw error;
        return json({ recipients: data ?? [] });
      }

      // ── List integration secrets ──
      case "list_secrets": {
        const { data } = await adminClient
          .from("integration_secrets")
          .select("name, updated_at");
        return json({ secrets: data ?? [] });
      }

      // ── Upsert integration secret ──
      case "upsert_secret": {
        const { name, value } = params;
        if (!name || !value) throw new Error("name and value required");
        const { error } = await adminClient
          .from("integration_secrets")
          .upsert(
            { name, value, updated_at: new Date().toISOString(), updated_by: user.id },
            { onConflict: "name" }
          );
        if (error) throw error;
        await auditLog(adminClient, user.id, "upsert_secret", name, { note: "Secret value updated" });
        return json({ success: true });
      }

      // ── Reveal integration secret (admin-only, audited) ──
      case "get_secret": {
        const { name } = params;
        if (!name) throw new Error("name required");
        const { data, error } = await adminClient
          .from("integration_secrets")
          .select("name, value, updated_at")
          .eq("name", name)
          .maybeSingle();
        if (error) throw error;
        if (!data) return json({ name, value: null, updated_at: null });
        await auditLog(adminClient, user.id, "reveal_secret", name);
        return json({ name: data.name, value: data.value, updated_at: data.updated_at });
      }

      // ── Get user details ──
      case "get_user_details": {
        const { user_id: duid } = params;
        if (!duid) throw new Error("user_id required");

        const { data: targetUser, error: tuErr } = await adminClient.auth.admin.getUserById(duid);
        if (tuErr || !targetUser?.user) throw new Error("User not found");

        const { data: profile } = await adminClient.from("profiles").select("*").eq("id", duid).maybeSingle();
        const { data: plan } = await adminClient.from("user_plans").select("*").eq("user_id", duid).maybeSingle();
        const { data: status } = await adminClient.from("user_status").select("*").eq("user_id", duid).maybeSingle();
        const { data: roles } = await adminClient.from("user_roles").select("role").eq("user_id", duid);
        const { data: reminders } = await adminClient
          .from("reminders")
          .select("*")
          .eq("user_id", duid)
          .order("created_at", { ascending: false })
          .limit(200);
        const { data: deliveryLogs } = await adminClient
          .from("delivery_logs")
          .select("*")
          .in("reminder_id", (reminders ?? []).map((r: any) => r.id))
          .order("created_at", { ascending: false })
          .limit(200);
        const { data: auditLogs } = await adminClient
          .from("audit_logs")
          .select("*")
          .eq("target", duid)
          .order("created_at", { ascending: false })
          .limit(100);

        // Get wallet
        const { data: wallet } = await adminClient
          .from("user_wallets")
          .select("balance")
          .eq("user_id", duid)
          .maybeSingle();

        return json({
          auth: {
            id: targetUser.user.id,
            email: targetUser.user.email,
            email_confirmed_at: targetUser.user.email_confirmed_at,
            created_at: targetUser.user.created_at,
            last_sign_in_at: targetUser.user.last_sign_in_at,
          },
          profile: profile ?? null,
          plan: plan?.plan ?? "free",
          is_disabled: status?.is_disabled ?? false,
          disabled_at: status?.disabled_at ?? null,
          roles: roles?.map((r: any) => r.role) ?? [],
          wallet_balance: wallet?.balance ?? 0,
          reminders: reminders ?? [],
          delivery_logs: deliveryLogs ?? [],
          audit_logs: auditLogs ?? [],
        });
      }

      // ── Update user profile (admin) ──
      case "update_user_profile": {
        const { user_id: upuid, full_name, phone_number } = params;
        if (!upuid) throw new Error("user_id required");

        const updates: Record<string, any> = {};
        if (full_name !== undefined) updates.full_name = full_name;
        if (phone_number !== undefined) {
          // Check uniqueness
          const { data: existing } = await adminClient
            .from("profiles")
            .select("id")
            .eq("phone_number", phone_number)
            .neq("id", upuid)
            .maybeSingle();
          if (existing) throw new Error("Phone number already in use by another user");
          updates.phone_number = phone_number;
        }

        if (Object.keys(updates).length > 0) {
          updates.updated_at = new Date().toISOString();
          const { error } = await adminClient.from("profiles").update(updates).eq("id", upuid);
          if (error) throw error;
          await auditLog(adminClient, user.id, "update_user_profile", upuid, updates);
        }
        return json({ success: true });
      }

      // ── Adjust wallet credits ──
      case "adjust_wallet": {
        const { user_id: wuid, amount, reason } = params;
        if (!wuid || typeof amount !== "number" || amount === 0) throw new Error("user_id and non-zero amount required");
        if (!reason || typeof reason !== "string" || reason.trim().length === 0) throw new Error("reason is required");

        const { data: wallet } = await adminClient.from("user_wallets").select("balance").eq("user_id", wuid).maybeSingle();
        const currentBalance = wallet?.balance ?? 0;
        const newBalance = currentBalance + amount;
        if (newBalance < 0) throw new Error("Insufficient balance: adjustment would result in negative balance");

        await adminClient.from("user_wallets").upsert({
          user_id: wuid, balance: newBalance, updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
        await adminClient.from("wallet_transactions").insert({
          user_id: wuid, type: "admin_adjustment", amount, reference: null,
          metadata: { reason: reason.trim(), admin_id: user.id },
        });
        await auditLog(adminClient, user.id, "adjust_wallet", wuid, { amount, reason: reason.trim(), new_balance: newBalance });
        return json({ success: true, new_balance: newBalance });
      }

      // ── Moderation: get pending reminders ──
      case "get_moderation_queue": {
        const { data } = await adminClient
          .from("reminders")
          .select("id, title, message, email_recipients, sms_recipients, delivery_channels, scheduled_datetime, sms_estimated_credits, user_id, created_at, priority")
          .eq("overall_status", "pending_approval")
          .order("created_at", { ascending: true })
          .limit(200);
        return json({ reminders: data ?? [] });
      }

      // ── Moderation: approve/reject/delete ──
      case "moderate_reminder": {
        const { reminder_id, decision, reason: modReason } = params;
        if (!reminder_id || !decision) throw new Error("reminder_id and decision required");

        if (decision === "approve") {
          const { error: upErr } = await adminClient.from("reminders").update({
            overall_status: "approved",
            status: "approved",
            reviewed_by: user.id,
            reviewed_at: new Date().toISOString(),
          }).eq("id", reminder_id);
          if (upErr) throw upErr;
          await auditLog(adminClient, user.id, "approve_reminder", reminder_id);
          return json({ success: true });
        } else if (decision === "reject") {
          const { error: upErr } = await adminClient.from("reminders").update({
            overall_status: "rejected",
            status: "rejected",
            reviewed_by: user.id,
            reviewed_at: new Date().toISOString(),
            rejection_reason: modReason || null,
          }).eq("id", reminder_id);
          if (upErr) throw upErr;
          await auditLog(adminClient, user.id, "reject_reminder", reminder_id, { reason: modReason });
          return json({ success: true });
        } else if (decision === "delete") {
          // Delete recipients first
          await adminClient.from("reminder_recipients").delete().eq("reminder_id", reminder_id);
          const { error: delErr } = await adminClient.from("reminders").delete().eq("id", reminder_id);
          if (delErr) throw delErr;
          await auditLog(adminClient, user.id, "delete_moderation_reminder", reminder_id);
          return json({ success: true });
        } else {
          throw new Error("Invalid decision. Use 'approve', 'reject', or 'delete'.");
        }
      }

      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.includes("Forbidden") ? 403 : msg.includes("Not authenticated") ? 401 : 500;
    return new Response(JSON.stringify({ error: msg }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
