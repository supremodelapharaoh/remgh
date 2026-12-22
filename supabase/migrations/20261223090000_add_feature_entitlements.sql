-- R1: central feature entitlement policies and per-user access windows.
-- Existing feature restrictions remain unchanged until later releases integrate this service.

CREATE TABLE IF NOT EXISTS public.feature_access_policies (
  feature_key text PRIMARY KEY,
  display_name text NOT NULL,
  description text NOT NULL DEFAULT '',
  feature_enabled boolean NOT NULL DEFAULT false,
  free_enabled boolean NOT NULL DEFAULT false,
  premium_enabled boolean NOT NULL DEFAULT false,
  free_duration_days integer NULL CHECK (free_duration_days IS NULL OR free_duration_days >= 0),
  premium_duration_days integer NULL CHECK (premium_duration_days IS NULL OR premium_duration_days >= 0),
  free_usage_limit integer NULL CHECK (free_usage_limit IS NULL OR free_usage_limit >= 0),
  premium_usage_limit integer NULL CHECK (premium_usage_limit IS NULL OR premium_usage_limit >= 0),
  duration_start_mode text NOT NULL DEFAULT 'first_use'
    CHECK (duration_start_mode IN ('first_use', 'registration')),
  expiry_behavior text NOT NULL DEFAULT 'block_new_generation'
    CHECK (expiry_behavior IN ('block_new_generation', 'read_only')),
  locked_screen_behavior text NOT NULL DEFAULT 'show_upgrade'
    CHECK (locked_screen_behavior IN ('show_upgrade', 'hide_feature')),
  upgrade_message text NOT NULL DEFAULT 'Upgrade to unlock this feature.',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.user_feature_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature_key text NOT NULL REFERENCES public.feature_access_policies(feature_key) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('free', 'premium')),
  first_used_at timestamptz NULL,
  starts_at timestamptz NULL,
  expires_at timestamptz NULL,
  usage_count integer NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, feature_key, tier)
);

CREATE INDEX IF NOT EXISTS idx_user_feature_access_user_feature
  ON public.user_feature_access (user_id, feature_key, tier);

CREATE TABLE IF NOT EXISTS public.feature_access_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  feature_key text NOT NULL,
  action text NOT NULL,
  old_policy jsonb NULL,
  new_policy jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feature_access_audit_created_at
  ON public.feature_access_audit (created_at DESC);

ALTER TABLE public.feature_access_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feature_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_access_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage feature access policies" ON public.feature_access_policies;
CREATE POLICY "Admins can manage feature access policies"
  ON public.feature_access_policies
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Users can view own feature access" ON public.user_feature_access;
CREATE POLICY "Users can view own feature access"
  ON public.user_feature_access
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all feature access" ON public.user_feature_access;
CREATE POLICY "Admins can view all feature access"
  ON public.user_feature_access
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins can view feature access audit" ON public.feature_access_audit;
CREATE POLICY "Admins can view feature access audit"
  ON public.feature_access_audit
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Atomic usage reservation. Called only by the trusted entitlement Edge Function.
CREATE OR REPLACE FUNCTION public.consume_feature_usage(
  p_user_id uuid,
  p_feature_key text,
  p_tier text,
  p_usage_limit integer
)
RETURNS TABLE (allowed boolean, usage_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resulting_count integer;
BEGIN
  INSERT INTO public.user_feature_access (
    user_id, feature_key, tier, first_used_at, usage_count, updated_at
  )
  VALUES (
    p_user_id, p_feature_key, p_tier, now(), 1, now()
  )
  ON CONFLICT (user_id, feature_key, tier)
  DO UPDATE SET
    usage_count = public.user_feature_access.usage_count + 1,
    first_used_at = COALESCE(public.user_feature_access.first_used_at, now()),
    updated_at = now()
  WHERE p_usage_limit IS NULL
     OR public.user_feature_access.usage_count < p_usage_limit
  RETURNING public.user_feature_access.usage_count INTO resulting_count;

  IF resulting_count IS NULL THEN
    SELECT ufa.usage_count INTO resulting_count
    FROM public.user_feature_access AS ufa
    WHERE ufa.user_id = p_user_id
      AND ufa.feature_key = p_feature_key
      AND ufa.tier = p_tier;

    RETURN QUERY SELECT false, COALESCE(resulting_count, 0);
  ELSE
    RETURN QUERY SELECT true, resulting_count;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_feature_usage(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_feature_usage(uuid, text, text, integer) TO service_role;

INSERT INTO public.feature_access_policies (
  feature_key, display_name, description, feature_enabled,
  free_enabled, premium_enabled, duration_start_mode
)
VALUES
  ('ai.goal_planning', 'AI Goal Planning', 'Personal goal assessment, strategic roadmaps and activity planning.', false, false, false, 'first_use'),
  ('ai.capacity_manager', 'Personal Daily Capacity Manager', 'Daily and weekly availability calculations and schedule conflict management.', false, false, false, 'first_use'),
  ('ai.financial_intelligence', 'Financial Intelligence', 'Evidence-based economic, company and industry research dashboard.', false, true, true, 'first_use'),
  ('ai.networking', 'Networking & Opportunity Discovery', 'Future opportunity research, networking and CV enrichment.', false, false, false, 'first_use')
ON CONFLICT (feature_key) DO NOTHING;

COMMENT ON TABLE public.feature_access_policies IS
  'Central feature policy configuration. Existing legacy feature gates are not changed by this table.';
COMMENT ON TABLE public.user_feature_access IS
  'Per-user, per-feature, per-tier first-use windows and usage counters.';
COMMENT ON TABLE public.feature_access_audit IS
  'Audit history for administrator changes to feature access policies.';
