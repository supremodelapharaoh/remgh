import { useQuery } from "@tanstack/react-query";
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
  sendDelay: number;
  branded: boolean;
  deliveryLogsAccess: "none" | "basic" | "full";
  canRetry: boolean;
  smsFallback: boolean;
}

const PLAN_LIMITS: Record<PlanType, PlanLimits> = {
  guest: {
    maxDailyReminders: 2, maxActiveReminders: 5, maxRecipients: 1,
    allowRecurring: false, allowSms: false, allowWhatsApp: false,
    sendDelay: 120, branded: true, deliveryLogsAccess: "none",
    canRetry: false, smsFallback: false,
  },
  free: {
    maxDailyReminders: 10, maxActiveReminders: Infinity, maxRecipients: 3,
    allowRecurring: true, allowSms: false, allowWhatsApp: false,
    sendDelay: 0, branded: true, deliveryLogsAccess: "basic",
    canRetry: false, smsFallback: false,
  },
  premium: {
    maxDailyReminders: Infinity, maxActiveReminders: Infinity, maxRecipients: Infinity,
    allowRecurring: true, allowSms: true, allowWhatsApp: true,
    sendDelay: 0, branded: false, deliveryLogsAccess: "full",
    canRetry: true, smsFallback: true,
  },
};

async function fetchUserPlan(userId: string): Promise<PlanType> {
  const { data: subscription, error: subscriptionError } = await supabase
    .from("subscriptions")
    .select("status, plan")
    .eq("user_id", userId)
    .maybeSingle();

  if (subscriptionError) throw subscriptionError;
  if (subscription?.status === "active" && subscription.plan === "premium") return "premium";

  const { data, error } = await supabase
    .from("user_plans")
    .select("plan")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data?.plan === "premium" ? "premium" : "free";
}

export function useUserPlan() {
  const { user } = useAuth();
  const userId = user?.id;

  const { data, isLoading } = useQuery({
    queryKey: ["user-plan", userId],
    queryFn: () => fetchUserPlan(userId!),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const plan: PlanType = userId ? (data ?? (isLoading ? "guest" : "free")) : "guest";
  const limits = PLAN_LIMITS[plan];

  return {
    plan,
    loading: !!userId && isLoading,
    isPaid: plan === "premium",
    isPremium: plan === "premium",
    isGuest: plan === "guest",
    isFree: plan === "free",
    limits,
  };
}
