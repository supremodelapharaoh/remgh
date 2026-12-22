-- Goal activity progress and user-approved missed-activity adjustments.
-- Activity progress remains separate from reminder delivery status.
CREATE TABLE IF NOT EXISTS public.goal_activity_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.goal_plans(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.goal_activities(id) ON DELETE CASCADE,
  original_date date NULL,
  proposed_date date NOT NULL,
  rationale text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_goal_activity_adjustments_user_status
  ON public.goal_activity_adjustments(user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_goal_activity_adjustments_activity
  ON public.goal_activity_adjustments(activity_id, created_at DESC);

ALTER TABLE public.goal_activity_adjustments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own goal activity adjustments"
  ON public.goal_activity_adjustments
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.goal_activities a
      JOIN public.goal_plans p ON p.id = a.plan_id
      WHERE a.id = goal_activity_adjustments.activity_id AND a.plan_id = goal_activity_adjustments.plan_id
        AND a.user_id = auth.uid() AND a.status = 'missed' AND p.user_id = auth.uid()
    )
  );

-- Approving an AI suggestion updates the activity and, when its linked reminder
-- is still queued, moves that reminder to 9:00 AM Africa/Accra on the new date.
-- A delivered reminder is left untouched; progress is not inferred from delivery.
CREATE OR REPLACE FUNCTION public.approve_goal_activity_adjustment(p_adjustment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  adjustment public.goal_activity_adjustments%ROWTYPE;
  activity public.goal_activities%ROWTYPE;
  reminder_updated boolean := false;
BEGIN
  SELECT * INTO adjustment
  FROM public.goal_activity_adjustments
  WHERE id = p_adjustment_id AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND OR adjustment.status <> 'pending' THEN
    RAISE EXCEPTION 'This adjustment is no longer available for approval.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO activity
  FROM public.goal_activities
  WHERE id = adjustment.activity_id
    AND plan_id = adjustment.plan_id
    AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND OR activity.status <> 'missed' THEN
    RAISE EXCEPTION 'Only a missed activity can use this adjustment.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.goal_activities
  SET activity_date = adjustment.proposed_date,
      status = 'approved',
      completed_at = NULL
  WHERE id = activity.id AND user_id = auth.uid();

  IF activity.reminder_id IS NOT NULL THEN
    UPDATE public.reminders
    SET scheduled_datetime = (adjustment.proposed_date::timestamp + time '09:00')
                               AT TIME ZONE 'Africa/Accra'
    WHERE id = activity.reminder_id
      AND user_id = auth.uid()
      AND status = 'scheduled'
      AND scheduled_datetime > now();
    reminder_updated := FOUND;
  END IF;

  UPDATE public.goal_activity_adjustments
  SET status = 'approved', reviewed_at = now()
  WHERE id = adjustment.id AND user_id = auth.uid();

  RETURN jsonb_build_object(
    'success', true,
    'reminder_rescheduled', reminder_updated
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_goal_activity_adjustment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_goal_activity_adjustment(uuid) TO authenticated;
