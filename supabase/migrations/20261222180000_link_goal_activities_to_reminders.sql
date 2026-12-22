-- Add an idempotency key for reminders created from approved goal activities.
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS goal_activity_id uuid NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminders_goal_activity_unique
  ON public.reminders(goal_activity_id)
  WHERE goal_activity_id IS NOT NULL;

COMMENT ON COLUMN public.reminders.goal_activity_id IS
  'Optional source activity. Unique so retries cannot create duplicate reminders for one goal activity.';
