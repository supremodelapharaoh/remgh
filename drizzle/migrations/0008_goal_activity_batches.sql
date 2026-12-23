-- Rolling, user-approved goal activity batches.
CREATE TABLE IF NOT EXISTS public.goal_activity_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.goal_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_number integer NOT NULL CHECK (batch_number > 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz NULL,
  CONSTRAINT goal_activity_batches_plan_batch_unique UNIQUE (plan_id, batch_number),
  CONSTRAINT goal_activity_batches_date_order CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_goal_activity_batches_user_plan
  ON public.goal_activity_batches(user_id, plan_id, batch_number);

ALTER TABLE public.goal_activity_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own goal activity batches"
  ON public.goal_activity_batches
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.goal_plans p
      WHERE p.id = goal_activity_batches.plan_id AND p.user_id = auth.uid()
    )
  );

-- Backfill the first and any already-existing batches. Approved plans remain approved;
-- drafts remain proposed until the user approves the plan.
INSERT INTO public.goal_activity_batches (
  plan_id, user_id, batch_number, start_date, end_date, summary, status, approved_at
)
SELECT
  p.id,
  p.user_id,
  COALESCE(a.batch_number, 1),
  COALESCE(MIN(a.activity_date), p.created_at::date),
  COALESCE(MAX(a.activity_date), p.created_at::date),
  CASE WHEN COALESCE(a.batch_number, 1) = 1 THEN 'Initial activity batch' ELSE 'Previously generated activity batch' END,
  CASE WHEN p.status IN ('approved','active','completed','paused') THEN 'approved' ELSE 'proposed' END,
  CASE WHEN p.status IN ('approved','active','completed','paused') THEN COALESCE(p.approved_at, p.updated_at) ELSE NULL END
FROM public.goal_plans p
LEFT JOIN public.goal_activities a ON a.plan_id = p.id
GROUP BY p.id, p.user_id, COALESCE(a.batch_number, 1), p.created_at, p.status, p.approved_at, p.updated_at
ON CONFLICT (plan_id, batch_number) DO NOTHING;

COMMENT ON TABLE public.goal_activity_batches IS
  'Tracks sequential 14- or 28-day goal activity batches. Generated batches remain proposed until the user approves them.';
