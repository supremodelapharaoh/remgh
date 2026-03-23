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

    const { amount_ghs, callback_url } = await req.json();
    if (!amount_ghs || amount_ghs < 1) {
      return new Response(JSON.stringify({ error: "amount_ghs must be at least 1" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const creditsToAdd = Math.floor(amount_ghs / 0.20);
    const amountPesewas = Math.round(amount_ghs * 100);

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

    // Build Paystack payload with callback_url so user returns to /wallet
    const paystackPayload: Record<string, unknown> = {
      amount: amountPesewas,
      email: user.email,
      currency: "GHS",
      metadata: {
        user_id: user.id,
        credits_to_add: creditsToAdd,
        amount_ghs,
        purpose: "wallet_topup",
      },
    };

    if (callback_url) {
      paystackPayload.callback_url = callback_url;
    }

    console.log("Initiating Paystack topup:", { user_id: user.id, amount_ghs, creditsToAdd, amountPesewas, hasCallback: !!callback_url });

    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secretRow.value}`,
      },
      body: JSON.stringify(paystackPayload),
    });

    const paystackData = await paystackRes.json();
    console.log("Paystack response:", { status: paystackData.status, message: paystackData.message });

    if (!paystackData.status) {
      return new Response(JSON.stringify({ error: paystackData.message || "Paystack initialization failed" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const reference = paystackData.data.reference;

    // Store pending wallet transaction
    const { error: insertError } = await supabase.from("wallet_transactions").insert({
      user_id: user.id,
      type: "topup_pending",
      amount: creditsToAdd,
      reference,
      metadata: { amount_ghs, amount_pesewas: amountPesewas, status: "pending" },
    });

    if (insertError) {
      console.error("Failed to insert pending transaction:", insertError);
    }

    return new Response(JSON.stringify({
      authorization_url: paystackData.data.authorization_url,
      reference,
      credits_to_add: creditsToAdd,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("paystack-initiate-topup error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
