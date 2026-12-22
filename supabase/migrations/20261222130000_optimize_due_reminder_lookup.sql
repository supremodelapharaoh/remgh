-- Speed up the scheduled-reminder lookup performed by send-reminder.
-- Partial index covers only reminders eligible for automatic processing.
CREATE INDEX IF NOT EXISTS idx_reminders_due_status_datetime
ON public.reminders (scheduled_datetime)
WHERE overall_status IN ('scheduled', 'approved');
