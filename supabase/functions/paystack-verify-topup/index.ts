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

    // Auth
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const userClient = createClient(supabaseUrl, anonKey);
    const { data: { user } } = await userClient.auth.getUser(token);
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { reference } = await req.json();
    if (!reference) {
      return new Response(JSON.stringify({ error: "reference is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if already credited (idempotency)
    const { data: existingTopup } = await supabase
      .from("wallet_transactions")
      .select("id")
      .eq("user_id", user.id)
      .eq("reference", reference)
      .eq("type", "topup")
      .maybeSingle();

    if (existingTopup) {
      // Already credited — return current balance
      const { data: wallet } = await supabase
        .from("user_wallets")
        .select("balance")
        .eq("user_id", user.id)
        .maybeSingle();
      return new Response(JSON.stringify({
        success: true,
        already_credited: true,
        balance: wallet?.balance ?? 0,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Get pending transaction to know credits_to_add
    const { data: pendingTx } = await supabase
      .from("wallet_transactions")
      .select("*")
      .eq("user_id", user.id)
      .eq("reference", reference)
      .eq("type", "topup_pending")
      .maybeSingle();

    if (!pendingTx) {
      return new Response(JSON.stringify({ error: "No pending transaction found for this reference" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const creditsToAdd = pendingTx.amount;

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

    if (status !== "success") {
      // Update pending tx metadata with failure
      await supabase.from("wallet_transactions")
        .update({ metadata: { ...((pendingTx.metadata as Record<string, unknown>) || {}), paystack_status: status } })
        .eq("id", pendingTx.id);

      return new Response(JSON.stringify({ success: false, status }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Credit wallet
    const { data: wallet } = await supabase
      .from("user_wallets")
      .select("balance")
      .eq("user_id", user.id)
      .maybeSingle();

    const currentBalance = wallet?.balance ?? 0;
    const newBalance = currentBalance + creditsToAdd;

    await supabase.from("user_wallets")
      .update({ balance: newBalance, updated_at: new Date().toISOString() })
      .eq("user_id", user.id);

    // Convert pending tx to completed topup
    await supabase.from("wallet_transactions")
      .update({
        type: "topup",
        metadata: {
          ...((pendingTx.metadata as Record<string, unknown>) || {}),
          paystack_status: "success",
          paid_at: paystackData.data?.paid_at,
          credited: true,
        },
      })
      .eq("id", pendingTx.id);

    return new Response(JSON.stringify({
      success: true,
      credits_added: creditsToAdd,
      balance: newBalance,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
