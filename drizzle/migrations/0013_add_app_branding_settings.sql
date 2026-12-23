-- Site-wide visual identity controlled from Admin Settings.
-- Mirrors supabase/migrations/20261223130000_add_app_branding_settings.sql; the storage bucket is created through the storage tool.
CREATE TABLE IF NOT EXISTS public.app_branding_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  app_name text NOT NULL DEFAULT 'RemGH',
  tagline text NOT NULL DEFAULT 'Simple reminders. Clear goals. Steady progress.',
  logo_url text,
  primary_color text NOT NULL DEFAULT '#FB9904',
  accent_color text NOT NULL DEFAULT '#B74D0A',
  background_color text NOT NULL DEFAULT '#17171F',
  surface_color text NOT NULL DEFAULT '#242431',
  text_color text NOT NULL DEFAULT '#F7F7F7',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);
GRANT SELECT ON public.app_branding_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_branding_settings TO authenticated;
GRANT ALL ON public.app_branding_settings TO service_role;
INSERT INTO public.app_branding_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.app_branding_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read app branding" ON public.app_branding_settings;
CREATE POLICY "Anyone can read app branding" ON public.app_branding_settings
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can manage app branding" ON public.app_branding_settings;
CREATE POLICY "Admins can manage app branding" ON public.app_branding_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Public can view branding assets" ON storage.objects;
CREATE POLICY "Public can view branding assets" ON storage.objects
  FOR SELECT USING (bucket_id = 'app-branding');
DROP POLICY IF EXISTS "Admins can upload branding assets" ON storage.objects;
CREATE POLICY "Admins can upload branding assets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'app-branding' AND public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Admins can update branding assets" ON storage.objects;
CREATE POLICY "Admins can update branding assets" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'app-branding' AND public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (bucket_id = 'app-branding' AND public.has_role(auth.uid(), 'admin'::public.app_role));
DROP POLICY IF EXISTS "Admins can delete branding assets" ON storage.objects;
CREATE POLICY "Admins can delete branding assets" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'app-branding' AND public.has_role(auth.uid(), 'admin'::public.app_role));