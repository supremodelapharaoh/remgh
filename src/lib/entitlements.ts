import { supabase } from "@/integrations/supabase/client";
import { getSupabaseFunctionError } from "@/lib/supabase-function-error";

export type FeatureKey =
  | "ai.goal_planning"
  | "ai.capacity_manager"
  | "ai.financial_intelligence"
  | "ai.networking"
  | "ai.linkedin_profile_import";

export interface FeatureEntitlement {
  allowed: boolean;
  reason?: string;
  tier?: "free" | "premium";
  feature_key?: string;
  expires_at?: string | null;
  usage_limit?: number | null;
  max_goal_duration_days?: number | null;
  usage_count?: number;
  remaining_uses?: number | null;
  can_view_history?: boolean;
  expiry_behavior?: "block_new_generation" | "read_only";
  locked_screen_behavior?: "show_upgrade" | "hide_feature";
  upgrade_message?: string;
}

export async function checkFeatureEntitlement(
  featureKey: FeatureKey,
  options: { markFirstUse?: boolean; consumeUsage?: boolean } = {},
): Promise<FeatureEntitlement> {
  const { data, error } = await supabase.functions.invoke("check-feature-entitlement", {
    body: {
      feature_key: featureKey,
      mark_first_use: options.markFirstUse === true,
      consume_usage: options.consumeUsage === true,
    },
  });

  if (error) {
    throw await getSupabaseFunctionError(error, "Could not verify access to this feature.");
  }
  return data as FeatureEntitlement;
}
