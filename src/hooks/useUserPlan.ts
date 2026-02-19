import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type PlanType = "free" | "paid";

export function useUserPlan() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<PlanType>("free");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setPlan("free");
      setLoading(false);
      return;
    }

    supabase
      .from("user_plans")
      .select("plan")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        setPlan((data?.plan as PlanType) ?? "free");
        setLoading(false);
      });
  }, [user]);

  return { plan, loading, isPaid: plan === "paid" };
}
