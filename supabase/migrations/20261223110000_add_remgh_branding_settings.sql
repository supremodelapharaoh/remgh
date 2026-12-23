ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS splash_logo_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS splash_brand_name text NOT NULL DEFAULT 'RemGH',
  ADD COLUMN IF NOT EXISTS splash_headline text NOT NULL DEFAULT 'Make room for what matters.',
  ADD COLUMN IF NOT EXISTS splash_intro text NOT NULL DEFAULT 'A little help to remember what matters, make progress on your goals, and keep moving forward.',
  ADD COLUMN IF NOT EXISTS splash_tagline text NOT NULL DEFAULT 'Simple reminders. Clear goals. Steady progress.',
  ADD COLUMN IF NOT EXISTS splash_accent_color text NOT NULL DEFAULT '#F59E0B',
  ADD COLUMN IF NOT EXISTS splash_background_color text NOT NULL DEFAULT '#09090B',
  ADD COLUMN IF NOT EXISTS splash_surface_color text NOT NULL DEFAULT '#18181B';

COMMENT ON COLUMN public.app_settings.splash_logo_url IS 'Public image URL for the RemGH splash/onboarding logo. Empty uses the built-in icon.';
