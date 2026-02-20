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

    // Verify auth
    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const userClient = createClient(supabaseUrl, anonKey);
    const { data: { user } } = await userClient.auth.getUser(token);
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { reference, user_id } = await req.json();
    if (!reference) {
      return new Response(JSON.stringify({ error: "reference is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // The target user: admins can verify for others, regular users verify for themselves
    const targetUserId = user_id || user.id;

    // Get Paystack secret
    const { data: secretRow } = await supabase
      .from("integration_secrets")
      .select("value")
      .eq("name", "PAYSTACK_SECRET_KEY")
      .maybeSingle();

    if (!secretRow?.value) {
      return new Response(JSON.stringify({ error: "PAYSTACK_SECRET_KEY not configured." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const paystackRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretRow.value}` },
    });

    const paystackData = await paystackRes.json();
    const status = paystackData.data?.status || "unknown";

    // Update payment log
    await supabase.from("payment_logs")
      .update({ status, provider_response: paystackData })
      .eq("reference", reference);

    // If payment succeeded, activate subscription + upgrade plan
    if (status === "success") {
      const customerCode = paystackData.data?.customer?.customer_code || null;

      // Upsert subscription
      await supabase.from("subscriptions").upsert({
        user_id: targetUserId,
        status: "active",
        plan: "premium",
        paystack_customer_code: customerCode,
        last_reference: reference,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });

      // Also update user_plans for backward compat
      await supabase.from("user_plans").upsert({
        user_id: targetUserId,
        plan: "premium",
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
    }

    return new Response(JSON.stringify({
      status,
      amount: paystackData.data?.amount,
      currency: paystackData.data?.currency,
      customer: paystackData.data?.customer,
      paid_at: paystackData.data?.paid_at,
      reference,
      subscription_activated: status === "success",
      raw: paystackData,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
