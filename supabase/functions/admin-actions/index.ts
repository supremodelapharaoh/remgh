import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function requireAdmin(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  console.log("[admin-actions] ENV check:", { supabaseUrl: !!supabaseUrl, anonKey: !!supabaseAnonKey, serviceKey: !!serviceKey });

  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  console.log("[admin-actions] authHeader present:", !!authHeader, "starts with Bearer:", authHeader?.startsWith("Bearer "));
  if (!authHeader) throw new Error("Not authenticated");

  const token = authHeader.replace(/^Bearer\s+/i, "");
  console.log("[admin-actions] token length:", token.length, "first 20 chars:", token.substring(0, 20));

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await userClient.auth.getUser(token);
  console.log("[admin-actions] getUser result:", { userId: user?.id, email: user?.email, error: error?.message });
  if (error || !user) throw new Error("Not authenticated: " + (error?.message || "no user returned"));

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, ...params } = await req.json();
    const { user, adminClient } = await requireAdmin(req);

    switch (action) {
      // ── Dashboard KPIs ──
      case "dashboard_stats": {
        const { data: reminders } = await adminClient.from("reminders").select("status, is_guest, created_at");
        const total = reminders?.length ?? 0;
        const sent = reminders?.filter(r => r.status === "sent").length ?? 0;
        const failed = reminders?.filter(r => r.status === "failed").length ?? 0;
        const scheduled = reminders?.filter(r => r.status === "scheduled").length ?? 0;
        const guestCount = reminders?.filter(r => r.is_guest).length ?? 0;
        const successRate = total > 0 ? Math.round((sent / total) * 100) : 0;

        const now = new Date();
        const daily: Record<string, number> = {};
        for (let i = 6; i >= 0; i--) {
          const d = new Date(now);
          d.setDate(d.getDate() - i);
          daily[d.toISOString().slice(0, 10)] = 0;
        }
        reminders?.forEach(r => {
          const day = r.created_at.slice(0, 10);
          if (daily[day] !== undefined) daily[day]++;
        });
        const recentActivity = Object.entries(daily).map(([date, count]) => ({ date, count }));

        return json({ total, sent, failed, scheduled, guestCount, successRate, recentActivity });
      }

      // ── List all users with roles ──
      case "list_users": {
        const { data: { users }, error } = await adminClient.auth.admin.listUsers({ perPage: 500 });
        if (error) throw error;

        const { data: roles } = await adminClient.from("user_roles").select("user_id, role");
        const { data: profiles } = await adminClient.from("profiles").select("id, display_name, email");

        const mapped = users.map(u => {
          const profile = profiles?.find(p => p.id === u.id);
          const userRoles = roles?.filter(r => r.user_id === u.id).map(r => r.role) ?? [];
          return {
            id: u.id,
            email: u.email,
            display_name: profile?.display_name,
            roles: userRoles,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
          };
        });
        return json({ users: mapped });
      }

      // ── Update user role ──
      case "set_role": {
        const { user_id, role } = params;
        if (!user_id || !role) throw new Error("user_id and role required");

        // Remove existing roles
        await adminClient.from("user_roles").delete().eq("user_id", user_id);
        // Insert new
        const { error } = await adminClient.from("user_roles").insert({ user_id, role });
        if (error) throw error;

        // Audit log
        await adminClient.from("audit_logs").insert({
          actor_user_id: user.id,
          action: "set_role",
          target: user_id,
          metadata: { role },
        });
        return json({ success: true });
      }

      // ── Remove role ──
      case "remove_role": {
        const { user_id: uid } = params;
        if (!uid) throw new Error("user_id required");
        await adminClient.from("user_roles").delete().eq("user_id", uid);
        await adminClient.from("audit_logs").insert({
          actor_user_id: user.id,
          action: "remove_role",
          target: uid,
        });
        return json({ success: true });
      }

      // ── Bulk delete reminders ──
      case "bulk_delete_reminders": {
        const { ids } = params;
        if (!ids?.length) throw new Error("ids required");
        const { error } = await adminClient.from("reminders").delete().in("id", ids);
        if (error) throw error;
        await adminClient.from("audit_logs").insert({
          actor_user_id: user.id,
          action: "bulk_delete_reminders",
          target: "reminders",
          metadata: { count: ids.length },
        });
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
        await adminClient.from("audit_logs").insert({
          actor_user_id: user.id,
          action: "update_setting",
          target: "app_settings",
          metadata: updates,
        });
        return json({ success: true });
      }

      // ── Get app settings (single row) ──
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

      // ── Get recipients for a reminder ──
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

      // ── List integration secrets (names + status only, never values) ──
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
        await adminClient.from("audit_logs").insert({
          actor_user_id: user.id,
          action: "upsert_secret",
          target: name,
          metadata: { note: "Secret value updated" },
        });
        return json({ success: true });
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

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
