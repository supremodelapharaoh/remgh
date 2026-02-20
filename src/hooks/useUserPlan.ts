import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type PlanType = "guest" | "free" | "premium";

export interface PlanLimits {
  maxDailyReminders: number;
  maxActiveReminders: number;
  maxRecipients: number;
  allowRecurring: boolean;
  allowSms: boolean;
  allowWhatsApp: boolean;
  sendDelay: number; // seconds
  branded: boolean;
  deliveryLogsAccess: "none" | "basic" | "full";
  canRetry: boolean;
  smsFallback: boolean;
}

const PLAN_LIMITS: Record<PlanType, PlanLimits> = {
  guest: {
    maxDailyReminders: 2,
    maxActiveReminders: 5,
    maxRecipients: 1,
    allowRecurring: false,
    allowSms: false,
    allowWhatsApp: false,
    sendDelay: 120,
    branded: true,
    deliveryLogsAccess: "none",
    canRetry: false,
    smsFallback: false,
  },
  free: {
    maxDailyReminders: 10,
    maxActiveReminders: Infinity,
    maxRecipients: 3,
    allowRecurring: true,
    allowSms: false,
    allowWhatsApp: false,
    sendDelay: 0,
    branded: true,
    deliveryLogsAccess: "basic",
    canRetry: false,
    smsFallback: false,
  },
  premium: {
    maxDailyReminders: Infinity,
    maxActiveReminders: Infinity,
    maxRecipients: Infinity,
    allowRecurring: true,
    allowSms: true,
    allowWhatsApp: true,
    sendDelay: 0,
    branded: false,
    deliveryLogsAccess: "full",
    canRetry: true,
    smsFallback: true,
  },
};

export function useUserPlan() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<PlanType>("guest");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setPlan("guest");
      setLoading(false);
      return;
    }

    // Check subscriptions first, fall back to user_plans
    supabase
      .from("subscriptions")
      .select("status, plan")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data: subRow }) => {
        if (subRow?.status === "active" && subRow?.plan === "premium") {
          setPlan("premium");
          setLoading(false);
        } else {
          supabase
            .from("user_plans")
            .select("plan")
            .eq("user_id", user.id)
            .maybeSingle()
            .then(({ data }) => {
              const p = data?.plan as string;
              setPlan(p === "premium" ? "premium" : "free");
              setLoading(false);
            });
        }
      });
  }, [user]);

  const limits = PLAN_LIMITS[plan];

  return {
    plan,
    loading,
    isPaid: plan === "premium",
    isPremium: plan === "premium",
    isGuest: plan === "guest",
    isFree: plan === "free",
    limits,
  };
}
