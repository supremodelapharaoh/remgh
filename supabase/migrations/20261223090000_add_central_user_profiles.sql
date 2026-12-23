-- Central user profile fields for profile management and AI personalization.
-- Existing account rows and goal-planning profile data are preserved.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS location text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS occupation text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS industry text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS education text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS experience text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS strengths text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS personal_goals text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS constraints text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS preferred_hours_per_week numeric(5,2),
  ADD COLUMN IF NOT EXISTS ai_personalization_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS profile_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS onboarding_path text,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_hours_per_week_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_preferred_hours_per_week_check
  CHECK (preferred_hours_per_week IS NULL OR preferred_hours_per_week BETWEEN 0 AND 168);

-- Ensure older auth accounts without a profile row can access the new profile page.
-- Use a unique placeholder phone number rather than guessing or overwriting a real number.
INSERT INTO public.profiles (id, email, full_name, phone_number)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name', ''),
  'unknown_' || u.id::text
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- Existing accounts have already passed first-run onboarding. New profiles
-- created after this migration keep onboarding_completed_at null.
UPDATE public.profiles SET onboarding_completed_at = now() WHERE onboarding_completed_at IS NULL;

-- Carry forward information users already entered in Goal Planning.
UPDATE public.profiles p
SET
  strengths = CASE WHEN cardinality(p.strengths) = 0 THEN gp.strengths ELSE p.strengths END,
  skills = CASE WHEN cardinality(p.skills) = 0 THEN gp.skills ELSE p.skills END,
  experience = CASE WHEN p.experience = '' THEN gp.experience ELSE p.experience END,
  interests = CASE WHEN cardinality(p.interests) = 0 THEN gp.interests ELSE p.interests END,
  constraints = CASE WHEN p.constraints = '' THEN gp.constraints ELSE p.constraints END,
  location = CASE WHEN p.location = '' THEN gp.location ELSE p.location END,
  preferred_hours_per_week = COALESCE(p.preferred_hours_per_week, gp.preferred_hours_per_week),
  profile_completed_at = COALESCE(p.profile_completed_at, gp.profile_completed_at)
FROM public.goal_planning_profiles gp
WHERE gp.user_id = p.id;

-- Keep the cached profile email in sync only after Supabase Auth has accepted an email change.
CREATE OR REPLACE FUNCTION public.sync_auth_user_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_updated ON auth.users;
CREATE TRIGGER on_auth_user_email_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.sync_auth_user_profile_email();

COMMENT ON COLUMN public.profiles.ai_personalization_enabled IS
  'Explicit user consent for eligible AI features to reuse saved profile information for personalization.';
