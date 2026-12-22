-- R3: Goal planning profile, plans, milestones and rolling activity batches.
-- User-owned data is isolated with RLS. No reminders are created until a user explicitly approves a plan.

CREATE TABLE IF NOT EXISTS public.goal_planning_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  strengths text[] NOT NULL DEFAULT '{}',
  skills text[] NOT NULL DEFAULT '{}',
  experience text NOT NULL DEFAULT '',
  interests text[] NOT NULL DEFAULT '{}',
  constraints text NOT NULL DEFAULT '',
  preferred_hours_per_week numeric(5,2) NULL CHECK (preferred_hours_per_week IS NULL OR preferred_hours_per_week BETWEEN 0 AND 168),
  location text NOT NULL DEFAULT '',
  profile_completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.goal_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'personal',
  goal_statement text NOT NULL,
  target_date date NULL,
  duration_days integer NOT NULL CHECK (duration_days BETWEEN 1 AND 3650),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','active','completed','paused','archived')),
  assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  roadmap jsonb NOT NULL DEFAULT '{}'::jsonb,
  plan_version integer NOT NULL DEFAULT 1 CHECK (plan_version > 0),
  approved_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goal_plans_user_status ON public.goal_plans(user_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.goal_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.goal_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  sequence integer NOT NULL DEFAULT 0,
  target_date date NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','skipped')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.goal_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.goal_plans(id) ON DELETE CASCADE,
  milestone_id uuid NULL REFERENCES public.goal_milestones(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  activity_date date NULL,
  duration_minutes integer NULL CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 1440),
  batch_number integer NOT NULL DEFAULT 1 CHECK (batch_number > 0),
  sequence integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','completed','missed','skipped')),
  reminder_id uuid NULL REFERENCES public.reminders(id) ON DELETE SET NULL,
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goal_activities_user_date ON public.goal_activities(user_id, activity_date);
CREATE INDEX IF NOT EXISTS idx_goal_activities_plan_batch ON public.goal_activities(plan_id, batch_number, sequence);

ALTER TABLE public.goal_planning_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own goal planning profile" ON public.goal_planning_profiles
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own goal plans" ON public.goal_plans
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own goal milestones" ON public.goal_milestones
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id AND EXISTS (
      SELECT 1 FROM public.goal_plans p WHERE p.id = plan_id AND p.user_id = auth.uid()
    )
  );
CREATE POLICY "Users manage own goal activities" ON public.goal_activities
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id AND EXISTS (
      SELECT 1 FROM public.goal_plans p WHERE p.id = plan_id AND p.user_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.update_goal_planning_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS goal_planning_profiles_updated_at ON public.goal_planning_profiles;
CREATE TRIGGER goal_planning_profiles_updated_at BEFORE UPDATE ON public.goal_planning_profiles
FOR EACH ROW EXECUTE FUNCTION public.update_goal_planning_updated_at();
DROP TRIGGER IF EXISTS goal_plans_updated_at ON public.goal_plans;
CREATE TRIGGER goal_plans_updated_at BEFORE UPDATE ON public.goal_plans
FOR EACH ROW EXECUTE FUNCTION public.update_goal_planning_updated_at();
DROP TRIGGER IF EXISTS goal_milestones_updated_at ON public.goal_milestones;
CREATE TRIGGER goal_milestones_updated_at BEFORE UPDATE ON public.goal_milestones
FOR EACH ROW EXECUTE FUNCTION public.update_goal_planning_updated_at();
DROP TRIGGER IF EXISTS goal_activities_updated_at ON public.goal_activities;
CREATE TRIGGER goal_activities_updated_at BEFORE UPDATE ON public.goal_activities
FOR EACH ROW EXECUTE FUNCTION public.update_goal_planning_updated_at();

COMMENT ON TABLE public.goal_activities IS
  'Proposed goal activities are separate from reminders. Reminder linkage is populated only after explicit user approval in a later integration step.';
