-- Track Arkesel-managed SMS scheduling separately from RemGH's hourly fallback.
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS sms_schedule_status text NOT NULL DEFAULT 'not_scheduled',
  ADD COLUMN IF NOT EXISTS sms_scheduled_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS sms_schedule_response jsonb NULL,
  ADD COLUMN IF NOT EXISTS sms_credits_deducted integer NOT NULL DEFAULT 0;

ALTER TABLE public.reminders
  DROP CONSTRAINT IF EXISTS reminders_sms_schedule_status_check;

ALTER TABLE public.reminders
  ADD CONSTRAINT reminders_sms_schedule_status_check
  CHECK (sms_schedule_status IN ('not_scheduled', 'scheduling', 'scheduled', 'failed', 'unknown', 'fallback'));

CREATE INDEX IF NOT EXISTS idx_reminders_sms_schedule_pending
  ON public.reminders (scheduled_datetime)
  WHERE sms_schedule_status IN ('not_scheduled', 'failed')
    AND overall_status IN ('approved', 'scheduled');
