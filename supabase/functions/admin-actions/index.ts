import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function requireAdmin(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const authHeader = req.headers.get("authorization");
  if (!authHeader) throw new Error("Not authenticated");

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { authorization: authHeader } },
  });
  const { data: { user }, error } = await userClient.auth.getUser();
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

        // Recent 7 days activity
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
          user_id: user.id,
          action: "set_role",
          target_type: "user",
          target_id: user_id,
          details: { role },
        });
        return json({ success: true });
      }

      // ── Remove role ──
      case "remove_role": {
        const { user_id: uid } = params;
        if (!uid) throw new Error("user_id required");
        await adminClient.from("user_roles").delete().eq("user_id", uid);
        await adminClient.from("audit_logs").insert({
          user_id: user.id,
          action: "remove_role",
          target_type: "user",
          target_id: uid,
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
          user_id: user.id,
          action: "bulk_delete_reminders",
          target_type: "reminder",
          details: { count: ids.length },
        });
        return json({ success: true, deleted: ids.length });
      }

      // ── Update app setting ──
      case "update_setting": {
        const { key, value } = params;
        if (!key) throw new Error("key required");
        const { error } = await adminClient
          .from("app_settings")
          .upsert({ key, value: JSON.parse(JSON.stringify(value)), updated_at: new Date().toISOString() });
        if (error) throw error;
        await adminClient.from("audit_logs").insert({
          user_id: user.id,
          action: "update_setting",
          target_type: "setting",
          target_id: key,
          details: { value },
        });
        return json({ success: true });
      }

      // ── Get app settings ──
      case "get_settings": {
        const { data } = await adminClient.from("app_settings").select("*");
        const settings: Record<string, any> = {};
        data?.forEach(s => { settings[s.key] = s.value; });
        return json({ settings });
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

      // ── Get delivery logs (reminders with sent/failed status) ──
      case "get_delivery_logs": {
        const limit = params.limit ?? 100;
        const { data } = await adminClient
          .from("reminders")
          .select("id, title, email, status, scheduled_datetime, created_at, is_guest")
          .in("status", ["sent", "failed"])
          .order("scheduled_datetime", { ascending: false })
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
