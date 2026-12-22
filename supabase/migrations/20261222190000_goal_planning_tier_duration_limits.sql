-- R3: Goal Planning tier-specific maximum roadmap duration.
-- This is distinct from feature_access_policies.*_duration_days, which controls
-- how long a user's access window lasts after first use/registration.

ALTER TABLE public.feature_access_policies
  ADD COLUMN IF NOT EXISTS free_max_goal_duration_days integer NULL
    CHECK (free_max_goal_duration_days IS NULL OR free_max_goal_duration_days >= 1),
  ADD COLUMN IF NOT EXISTS premium_max_goal_duration_days integer NULL
    CHECK (premium_max_goal_duration_days IS NULL OR premium_max_goal_duration_days >= 1);

-- Free defaults to a 3-day maximum for this and any future Goal Planning policy row.
ALTER TABLE public.feature_access_policies
  ALTER COLUMN free_max_goal_duration_days SET DEFAULT 3;

-- Premium is unlimited unless an admin sets a cap.
UPDATE public.feature_access_policies
SET free_max_goal_duration_days = COALESCE(free_max_goal_duration_days, 3)
WHERE feature_key = 'ai.goal_planning';

CREATE OR REPLACE FUNCTION public.enforce_goal_plan_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_tier text;
  policy public.feature_access_policies%ROWTYPE;
  max_days integer;
BEGIN
  -- Only enforce on creation or when a user changes the requested duration.
  IF TG_OP = 'UPDATE' AND NEW.duration_days IS NOT DISTINCT FROM OLD.duration_days THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required for Goal Planning.'
      USING ERRCODE = '42501';
  END IF;

  SELECT CASE
    WHEN s.status = 'active' AND s.plan = 'premium' THEN 'premium'
    WHEN up.plan = 'premium' THEN 'premium'
    ELSE 'free'
  END
  INTO resolved_tier
  FROM (SELECT NEW.user_id AS user_id) owner
  LEFT JOIN public.subscriptions s ON s.user_id = owner.user_id
  LEFT JOIN public.user_plans up ON up.user_id = owner.user_id;

  SELECT * INTO policy
  FROM public.feature_access_policies
  WHERE feature_key = 'ai.goal_planning';

  IF NOT FOUND OR NOT policy.feature_enabled THEN
    RAISE EXCEPTION 'AI Goal Planning is currently unavailable.'
      USING ERRCODE = '42501';
  END IF;

  IF resolved_tier = 'premium' AND NOT policy.premium_enabled THEN
    RAISE EXCEPTION 'Goal Planning is not enabled for your plan.'
      USING ERRCODE = '42501';
  ELSIF resolved_tier = 'free' AND NOT policy.free_enabled THEN
    RAISE EXCEPTION 'Goal Planning is not enabled for your plan. Please check the available plan options.'
      USING ERRCODE = '42501';
  END IF;

  max_days := CASE WHEN resolved_tier = 'premium'
    THEN policy.premium_max_goal_duration_days
    ELSE policy.free_max_goal_duration_days
  END;

  IF NEW.duration_days IS NULL OR NEW.duration_days < 1 THEN
    RAISE EXCEPTION 'Goal duration must be at least one day.';
  END IF;

  IF max_days IS NOT NULL AND NEW.duration_days > max_days THEN
    RAISE EXCEPTION 'Your % plan allows a maximum goal duration of % day(s).', resolved_tier, max_days
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_goal_plan_entitlement ON public.goal_plans;
CREATE TRIGGER trg_enforce_goal_plan_entitlement
  BEFORE INSERT OR UPDATE OF duration_days ON public.goal_plans
  FOR EACH ROW EXECUTE FUNCTION public.enforce_goal_plan_entitlement();

REVOKE ALL ON FUNCTION public.enforce_goal_plan_entitlement() FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.feature_access_policies.free_max_goal_duration_days IS
  'Maximum number of days allowed in a single AI Goal Planning roadmap for Free users; NULL means unlimited.';
COMMENT ON COLUMN public.feature_access_policies.premium_max_goal_duration_days IS
  'Maximum number of days allowed in a single AI Goal Planning roadmap for Premium users; NULL means unlimited.';
