-- Persist first-run onboarding choices for signed-in users.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_path text,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;

-- Existing and new accounts complete this once on their first launch after
-- onboarding is introduced. The timestamp is set only after their choice.
