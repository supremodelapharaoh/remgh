-- Persist first-run onboarding choices for signed-in users.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_path text,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;

-- Existing accounts should not be interrupted by the new first-run experience.
-- New profile rows created after this migration remain null and will see onboarding.
UPDATE public.profiles
SET onboarding_completed_at = now()
WHERE onboarding_completed_at IS NULL;
