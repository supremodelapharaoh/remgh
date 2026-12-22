-- Immutable goal plan snapshots and user-approved roadmap regeneration proposals.
CREATE TABLE IF NOT EXISTS public.goal_plan_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.goal_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number > 0),
  change_reason text NOT NULL DEFAULT 'Roadmap regeneration',
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT goal_plan_versions_plan_version_unique UNIQUE (plan_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_goal_plan_versions_user_plan
  ON public.goal_plan_versions(user_id, plan_id, version_number DESC);

ALTER TABLE public.goal_plan_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own goal plan versions"
  ON public.goal_plan_versions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
-- Version snapshots are written only by the approval function; users can read but not forge history.

CREATE TABLE IF NOT EXISTS public.goal_plan_regeneration_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.goal_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  proposed_title text NOT NULL,
  proposed_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  proposed_roadmap jsonb NOT NULL DEFAULT '{}'::jsonb,
  rationale text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_goal_plan_regeneration_proposals_user_plan
  ON public.goal_plan_regeneration_proposals(user_id, plan_id, created_at DESC);

-- A plan can have only one outstanding revision request at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_goal_plan_one_pending_regeneration
  ON public.goal_plan_regeneration_proposals(plan_id)
  WHERE status = 'pending';

ALTER TABLE public.goal_plan_regeneration_proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own goal plan regeneration proposals"
  ON public.goal_plan_regeneration_proposals FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users create own goal plan regeneration proposals"
  ON public.goal_plan_regeneration_proposals FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending' AND EXISTS (
    SELECT 1 FROM public.goal_plans p WHERE p.id = goal_plan_regeneration_proposals.plan_id AND p.user_id = auth.uid()
  ));
CREATE POLICY "Users decline own pending goal plan regeneration proposals"
  ON public.goal_plan_regeneration_proposals FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND status = 'pending')
  WITH CHECK (auth.uid() = user_id AND status = 'rejected');

CREATE OR REPLACE FUNCTION public.approve_goal_plan_regeneration(p_proposal_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_proposal public.goal_plan_regeneration_proposals%ROWTYPE;
  v_plan public.goal_plans%ROWTYPE;
  v_next_version integer;
  v_snapshot jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_proposal
  FROM public.goal_plan_regeneration_proposals
  WHERE id = p_proposal_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Proposal not found'; END IF;
  IF v_proposal.status <> 'pending' THEN RAISE EXCEPTION 'This proposal has already been reviewed'; END IF;

  SELECT * INTO v_plan
  FROM public.goal_plans
  WHERE id = v_proposal.plan_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Goal plan not found'; END IF;

  v_next_version := GREATEST(COALESCE(v_plan.plan_version, 1), 1);
  SELECT jsonb_build_object(
    'plan', to_jsonb(v_plan),
    'milestones', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.sequence) FROM public.goal_milestones m WHERE m.plan_id = v_plan.id), '[]'::jsonb),
    'activities', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.batch_number, a.sequence) FROM public.goal_activities a WHERE a.plan_id = v_plan.id), '[]'::jsonb),
    'batches', COALESCE((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.batch_number) FROM public.goal_activity_batches b WHERE b.plan_id = v_plan.id), '[]'::jsonb)
  ) INTO v_snapshot;

  INSERT INTO public.goal_plan_versions(plan_id, user_id, version_number, change_reason, snapshot)
  VALUES (v_plan.id, v_user_id, v_next_version, 'Before approved roadmap regeneration', v_snapshot);

  UPDATE public.goal_plans
  SET title = v_proposal.proposed_title,
      assessment = v_proposal.proposed_assessment,
      -- Preserve the existing milestone roadmap; this revision updates strategic direction only.
      roadmap = jsonb_set(
        v_proposal.proposed_roadmap,
        '{milestones}',
        COALESCE(v_plan.roadmap->'milestones', '[]'::jsonb),
        true
      ),
      plan_version = v_next_version + 1,
      updated_at = now()
  WHERE id = v_plan.id AND user_id = v_user_id;

  UPDATE public.goal_plan_regeneration_proposals
  SET status = 'approved', reviewed_at = now()
  WHERE id = v_proposal.id;

  RETURN jsonb_build_object('approved', true, 'archived_version', v_next_version, 'current_version', v_next_version + 1);
END;
$$;

REVOKE ALL ON FUNCTION public.approve_goal_plan_regeneration(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_goal_plan_regeneration(uuid) TO authenticated;
