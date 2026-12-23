ALTER TABLE public.app_branding_settings
  ADD COLUMN IF NOT EXISTS favicon_url text,
  ADD COLUMN IF NOT EXISTS footer_copyright text NOT NULL DEFAULT '© {year} RemGH. All rights reserved.';
