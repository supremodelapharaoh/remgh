import { supabase } from "@/integrations/supabase/client";
import { getSupabaseFunctionError } from "@/lib/supabase-function-error";
import type { FeatureKey } from "@/lib/entitlements";

export type AiPromptKey =
  | "goal_planning"
  | "capacity_manager"
  | "financial_intelligence"
  | "networking"
  | "linkedin_profile_import";

export interface AiGatewayResponse {
  success: true;
  content: string;
  model: string;
  usage: {
    input_tokens: number | null;
    output_tokens: number | null;
  };
  entitlement: {
    tier: "free" | "premium";
    remaining_uses: number | null;
    expires_at: string | null;
  };
}

export class AiGatewayError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = "ai_request_failed", status = 500) {
    super(message);
    this.name = "AiGatewayError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Calls RemGH's server-side AI gateway. Feature entitlement, usage limits,
 * prompt selection, model routing and Lovable credentials are enforced server-side.
 * User input and generated output are not stored in the usage ledger.
 */
export async function requestRemGhAi(
  promptKey: AiPromptKey,
  input: string | Record<string, unknown> | unknown[],
): Promise<AiGatewayResponse> {
  const { data, error } = await supabase.functions.invoke("ai-gateway", {
    body: { prompt_key: promptKey, input },
  });

  if (error) {
    const detail = await getSupabaseFunctionError(error, "The AI request could not be completed.");
    throw new AiGatewayError(detail.message, detail.code, detail.status);
  }
  if (!data?.success || typeof data.content !== "string") {
    throw new AiGatewayError(
      data?.error || "AI request failed",
      data?.code || "ai_request_failed",
      data?.code === "lovable_credits_exhausted" ? 402 : 500,
    );
  }
  return data as AiGatewayResponse;
}

export const AI_PROMPT_FEATURE: Record<AiPromptKey, FeatureKey> = {
  goal_planning: "ai.goal_planning",
  capacity_manager: "ai.capacity_manager",
  financial_intelligence: "ai.financial_intelligence",
  networking: "ai.networking",
  linkedin_profile_import: "ai.linkedin_profile_import",
};
