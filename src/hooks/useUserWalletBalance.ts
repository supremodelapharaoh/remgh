import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export function useUserWalletBalance() {
  const { user } = useAuth();
  const userId = user?.id;

  const { data, isLoading } = useQuery({
    queryKey: ["user-wallet-balance", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_wallets")
        .select("balance")
        .eq("user_id", userId!)
        .maybeSingle();

      if (error) throw error;
      return data?.balance ?? 0;
    },
    enabled: !!userId,
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  return { walletBalance: userId ? (data ?? null) : null, loading: !!userId && isLoading };
}
