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

    console.log("Verifying topup:", { user_id: user.id, reference });

    // Check if already credited (idempotency)
    const { data: existingTopup } = await supabase
      .from("wallet_transactions")
      .select("id")
      .eq("user_id", user.id)
      .eq("reference", reference)
      .eq("type", "topup")
      .maybeSingle();

    if (existingTopup) {
      const { data: wallet } = await supabase
        .from("user_wallets")
        .select("balance")
        .eq("user_id", user.id)
        .maybeSingle();
      console.log("Already credited, returning balance:", wallet?.balance);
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
      console.log("No pending transaction found for reference:", reference);
      return new Response(JSON.stringify({ error: "No pending transaction found for this reference" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const creditsToAdd = pendingTx.amount;
    console.log("Found pending tx:", { id: pendingTx.id, creditsToAdd });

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
    console.log("Paystack verify response:", { status, reference });

    if (status !== "success") {
      await supabase.from("wallet_transactions")
        .update({ metadata: { ...((pendingTx.metadata as Record<string, unknown>) || {}), paystack_status: status } })
        .eq("id", pendingTx.id);

      return new Response(JSON.stringify({ success: false, status }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Ensure wallet exists (upsert)
    const { data: wallet } = await supabase
      .from("user_wallets")
      .select("balance")
      .eq("user_id", user.id)
      .maybeSingle();

    let currentBalance = 0;

    if (!wallet) {
      console.log("Wallet not found, creating for user:", user.id);
      const { error: upsertErr } = await supabase
        .from("user_wallets")
        .upsert({ user_id: user.id, balance: 0, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (upsertErr) {
        console.error("Failed to create wallet:", upsertErr);
      }
    } else {
      currentBalance = wallet.balance;
    }

    const newBalance = currentBalance + creditsToAdd;
    console.log("Crediting wallet:", { currentBalance, creditsToAdd, newBalance });

    const { error: updateErr } = await supabase.from("user_wallets")
      .update({ balance: newBalance, updated_at: new Date().toISOString() })
      .eq("user_id", user.id);

    if (updateErr) {
      console.error("Failed to update wallet balance:", updateErr);
      return new Response(JSON.stringify({ error: "Failed to update wallet balance" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Convert pending tx to completed topup
    const { error: txUpdateErr } = await supabase.from("wallet_transactions")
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

    if (txUpdateErr) {
      console.error("Failed to update transaction:", txUpdateErr);
    }

    console.log("Topup successful:", { credits_added: creditsToAdd, balance: newBalance });

    return new Response(JSON.stringify({
      success: true,
      credits_added: creditsToAdd,
      balance: newBalance,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("paystack-verify-topup error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
