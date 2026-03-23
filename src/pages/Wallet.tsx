import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, RequireAuth } from "@/lib/auth";
import AppHeader from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Wallet as WalletIcon, ArrowUpCircle, ArrowDownCircle, RefreshCw, History, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const CREDIT_RATE_GHS = 0.20;

interface WalletTransaction {
  id: string;
  type: string;
  amount: number;
  reference: string | null;
  created_at: string;
}

function WalletContent() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [topUpGhs, setTopUpGhs] = useState("");
  const [paying, setPaying] = useState(false);
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const loadWallet = useCallback(async () => {
    if (!user) return;
    const [walletRes, txRes] = await Promise.all([
      supabase.from("user_wallets").select("balance").eq("user_id", user.id).maybeSingle(),
      supabase.from("wallet_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
    ]);
    setBalance(walletRes.data?.balance ?? 0);
    setTransactions((txRes.data as WalletTransaction[]) ?? []);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    loadWallet().finally(() => setLoading(false));

    // Auto-verify if returning from Paystack with reference in URL
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("reference") || params.get("trxref");
    if (ref) {
      setPendingRef(ref);
      // Clean URL
      window.history.replaceState({}, "", window.location.pathname);
      // Auto-verify
      verifyPayment(ref);
    }
  }, [user]);

  const estimatedCredits = topUpGhs ? Math.floor(parseFloat(topUpGhs) / CREDIT_RATE_GHS) : 0;

  const handleTopUp = async () => {
    const amount = parseFloat(topUpGhs);
    if (!amount || amount < 1 || !user?.email) {
      toast({ title: "Enter a valid amount (min GHS 1)", variant: "destructive" });
      return;
    }
    setPaying(true);
    try {
      const callbackUrl = `${window.location.origin}/wallet`;
      const { data, error } = await supabase.functions.invoke("paystack-initiate-topup", {
        body: { amount_ghs: amount, callback_url: callbackUrl },
      });
      if (error || !data?.authorization_url) {
        toast({ title: "Payment failed", description: data?.error || error?.message, variant: "destructive" });
        return;
      }
      setPendingRef(data.reference);
      window.location.href = data.authorization_url;
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setPaying(false);
    }
  };

  const verifyPayment = async (ref?: string) => {
    const reference = ref || pendingRef;
    if (!reference) return;
    setVerifying(true);
    try {
      const { data, error } = await supabase.functions.invoke("paystack-verify-topup", {
        body: { reference },
      });
      if (error) {
        toast({ title: "Verification failed", description: error.message, variant: "destructive" });
        return;
      }
      if (data?.success) {
        toast({ title: "Top-up successful!", description: `${data.already_credited ? "Already credited." : `+${data.credits_added} credits added.`} Balance: ${data.balance}` });
        setBalance(data.balance);
        setPendingRef(null);
        await loadWallet();
      } else {
        toast({ title: "Payment not confirmed", description: `Status: ${data?.status || "unknown"}`, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setVerifying(false);
    }
  };

  const typeIcon = (type: string) => {
    if (type === "topup" || type === "refund") return <ArrowUpCircle className="h-4 w-4 text-green-600" />;
    if (type === "topup_pending") return <RefreshCw className="h-4 w-4 text-yellow-500" />;
    if (type.includes("deduction")) return <ArrowDownCircle className="h-4 w-4 text-red-500" />;
    return <RefreshCw className="h-4 w-4 text-muted-foreground" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-8 space-y-6">
      {/* Balance */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 pb-2">
          <WalletIcon className="h-6 w-6 text-primary" />
          <CardTitle className="text-lg">Your Wallet</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-4xl font-bold">{balance ?? 0} <span className="text-base font-normal text-muted-foreground">credits</span></p>
          <p className="text-xs text-muted-foreground">SMS credits are deducted only when an approved reminder is sent successfully. Rejected reminders are not charged.</p>
        </CardContent>
      </Card>

      {/* Pending verification */}
      {pendingRef && (
        <Card className="border-yellow-400">
          <CardContent className="py-4 space-y-2">
            <p className="text-sm text-muted-foreground">Payment pending verification</p>
            <p className="text-xs font-mono text-muted-foreground">{pendingRef}</p>
            <Button onClick={() => verifyPayment()} disabled={verifying} className="w-full">
              {verifying ? "Verifying…" : (
                <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> Verify Payment</span>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Top Up */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top Up</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            {[10, 20, 50].map((v) => (
              <Button key={v} variant={topUpGhs === String(v) ? "default" : "outline"} size="sm" onClick={() => setTopUpGhs(String(v))}>
                GHS {v}
              </Button>
            ))}
          </div>
          <Input
            type="number"
            min={1}
            placeholder="Amount in GHS"
            value={topUpGhs}
            onChange={(e) => setTopUpGhs(e.target.value)}
          />
          {estimatedCredits > 0 && (
            <p className="text-sm text-muted-foreground">≈ <strong>{estimatedCredits}</strong> credits (GHS {CREDIT_RATE_GHS}/credit)</p>
          )}
          <Button className="w-full" onClick={handleTopUp} disabled={paying || !topUpGhs}>
            {paying ? "Redirecting…" : "Pay with Paystack"}
          </Button>
        </CardContent>
      </Card>

      {/* Transaction History */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <History className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">Transaction History</CardTitle>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No transactions yet.</p>
          ) : (
            <div className="divide-y">
              {transactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between py-2 text-sm">
                  <div className="flex items-center gap-2">
                    {typeIcon(tx.type)}
                    <div>
                      <span className="font-medium capitalize">{tx.type.replace(/_/g, " ")}</span>
                      {tx.reference && <span className="ml-2 text-xs text-muted-foreground">{tx.reference}</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={tx.amount >= 0 ? "text-green-600 font-medium" : "text-red-500 font-medium"}>
                      {tx.amount >= 0 ? "+" : ""}{tx.amount}
                    </span>
                    <p className="text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

export default function Wallet() {
  return (
    <RequireAuth>
      <div className="min-h-screen bg-background">
        <AppHeader />
        <WalletContent />
      </div>
    </RequireAuth>
  );
}
