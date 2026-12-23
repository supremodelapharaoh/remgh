-- R2: Lovable AI gateway, request ledger, prompt registry and spending safeguards.
-- No provider API keys are stored in RemGH. Lovable manages LOVABLE_API_KEY per project.

CREATE TABLE IF NOT EXISTS public.ai_gateway_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  enabled boolean NOT NULL DEFAULT false,
  default_model text NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
  max_output_tokens integer NOT NULL DEFAULT 1800 CHECK (max_output_tokens BETWEEN 128 AND 8192),
  max_input_characters integer NOT NULL DEFAULT 12000 CHECK (max_input_characters BETWEEN 500 AND 100000),
  max_requests_per_user_month integer NOT NULL DEFAULT 30 CHECK (max_requests_per_user_month BETWEEN 0 AND 100000),
  max_requests_per_user_day integer NOT NULL DEFAULT 5 CHECK (max_requests_per_user_day BETWEEN 0 AND 10000),
  max_requests_global_day integer NOT NULL DEFAULT 500 CHECK (max_requests_global_day BETWEEN 0 AND 1000000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.ai_gateway_settings (id) VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ai_prompt_templates (
  prompt_key text PRIMARY KEY,
  feature_key text NOT NULL REFERENCES public.feature_access_policies(feature_key) ON DELETE CASCADE,
  display_name text NOT NULL,
  system_prompt text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.ai_prompt_templates (prompt_key, feature_key, display_name, system_prompt)
VALUES
 ('goal_planning', 'ai.goal_planning', 'Goal Planning', 'You are RemGH Goal Planning assistant. Help users clarify goals and produce realistic, actionable guidance. Be honest about uncertainty. Do not create reminders or schedule activities. Return clear, structured output.'),
 ('capacity_manager', 'ai.capacity_manager', 'Capacity Manager', 'You are RemGH Capacity Manager assistant. Help interpret a user-provided schedule and explain capacity or conflicts. Do not invent calendar commitments and do not create, move, or delete reminders.'),
 ('financial_intelligence', 'ai.financial_intelligence', 'Financial Intelligence', 'You are RemGH Financial Intelligence research assistant. Provide educational, evidence-aware analysis only. Do not give personalized investment instructions, price targets, or guarantees. Clearly distinguish facts, assumptions, scenarios, and uncertainty.'),
 ('networking', 'ai.networking', 'Networking & Opportunity Discovery', 'You are RemGH opportunity research assistant. Provide practical, truthful guidance. Do not fabricate employers, vacancies, contacts, qualifications, or sources.')
ON CONFLICT (prompt_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ai_usage_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature_key text NOT NULL REFERENCES public.feature_access_policies(feature_key) ON DELETE RESTRICT,
  prompt_key text NOT NULL REFERENCES public.ai_prompt_templates(prompt_key) ON DELETE RESTRICT,
  prompt_version integer NOT NULL,
  model text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'blocked')),
  input_tokens integer NULL CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens integer NULL CHECK (output_tokens IS NULL OR output_tokens >= 0),
  latency_ms integer NULL CHECK (latency_ms IS NULL OR latency_ms >= 0),
  error_code text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created ON public.ai_usage_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_feature_created ON public.ai_usage_ledger(feature_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_status_created ON public.ai_usage_ledger(status, created_at DESC);

ALTER TABLE public.ai_gateway_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_prompt_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage AI gateway settings" ON public.ai_gateway_settings;
CREATE POLICY "Admins manage AI gateway settings" ON public.ai_gateway_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins manage AI prompts" ON public.ai_prompt_templates;
CREATE POLICY "Admins manage AI prompts" ON public.ai_prompt_templates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Users view own AI usage" ON public.ai_usage_ledger;
CREATE POLICY "Users view own AI usage" ON public.ai_usage_ledger
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all AI usage" ON public.ai_usage_ledger;
CREATE POLICY "Admins view all AI usage" ON public.ai_usage_ledger
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Atomic request reservation prevents concurrent requests bypassing user/global caps.
CREATE OR REPLACE FUNCTION public.reserve_ai_request(
  p_user_id uuid,
  p_feature_key text,
  p_prompt_key text,
  p_prompt_version integer,
  p_model text,
  p_user_month_limit integer,
  p_user_day_limit integer,
  p_global_day_limit integer
)
RETURNS TABLE (allowed boolean, ledger_id uuid, reason text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  month_count integer;
  user_day_count integer;
  global_day_count integer;
  new_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));
  SELECT count(*) INTO month_count
    FROM public.ai_usage_ledger
    WHERE user_id = p_user_id
      AND created_at >= date_trunc('month', now())
      AND status <> 'blocked';
  SELECT count(*) INTO user_day_count
    FROM public.ai_usage_ledger
    WHERE user_id = p_user_id
      AND created_at >= date_trunc('day', now())
      AND status <> 'blocked';
  IF p_user_month_limit = 0 OR month_count >= p_user_month_limit THEN
    RETURN QUERY SELECT false, NULL::uuid, 'user_month_limit'::text; RETURN;
  END IF;
  IF p_user_day_limit = 0 OR user_day_count >= p_user_day_limit THEN
    RETURN QUERY SELECT false, NULL::uuid, 'user_day_limit'::text; RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('remgh-ai-global-daily'));
  SELECT count(*) INTO global_day_count
    FROM public.ai_usage_ledger
    WHERE created_at >= date_trunc('day', now())
      AND status <> 'blocked';
  IF p_global_day_limit = 0 OR global_day_count >= p_global_day_limit THEN
    RETURN QUERY SELECT false, NULL::uuid, 'global_day_limit'::text; RETURN;
  END IF;

  INSERT INTO public.ai_usage_ledger (
    user_id, feature_key, prompt_key, prompt_version, model, status
  ) VALUES (
    p_user_id, p_feature_key, p_prompt_key, p_prompt_version, p_model, 'pending'
  ) RETURNING id INTO new_id;
  RETURN QUERY SELECT true, new_id, NULL::text;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_ai_request(uuid, text, text, integer, text, integer, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ai_request(uuid, text, text, integer, text, integer, integer, integer)
  TO service_role;

COMMENT ON TABLE public.ai_usage_ledger IS
  'Metadata-only AI usage ledger. Prompts, user inputs and generated responses are intentionally not stored.';
