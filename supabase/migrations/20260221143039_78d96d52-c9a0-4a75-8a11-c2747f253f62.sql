
-- Add multi-channel and moderation columns to reminders
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS delivery_channels text[] NOT NULL DEFAULT '{email}',
  ADD COLUMN IF NOT EXISTS email_recipients text[] NULL,
  ADD COLUMN IF NOT EXISTS sms_recipients text[] NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason text NULL,
  ADD COLUMN IF NOT EXISTS sms_char_count integer NULL,
  ADD COLUMN IF NOT EXISTS sms_segments integer NULL,
  ADD COLUMN IF NOT EXISTS sms_estimated_credits integer NULL;
