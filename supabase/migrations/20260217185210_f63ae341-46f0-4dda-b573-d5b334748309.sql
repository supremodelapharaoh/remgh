
-- Drop existing tables (cascade to remove dependent policies/triggers)
DROP TABLE IF EXISTS public.app_settings CASCADE;
DROP TABLE IF EXISTS public.delivery_logs CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;

-- 1) app_settings (single-row, id=1)
CREATE TABLE public.app_settings (
  id int PRIMARY KEY DEFAULT 1,
  sms_enabled boolean NOT NULL DEFAULT true,
  sms_sender_id text NOT NULL DEFAULT 'KarKer',
  default_channel text NOT NULL DEFAULT 'email',
  guest_daily_reminder_limit int NOT NULL DEFAULT 2,
  user_sms_daily_limit int NOT NULL DEFAULT 50,
  guest_sms_daily_limit int NOT NULL DEFAULT 0,
  max_recipients_per_reminder int NOT NULL DEFAULT 10,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read settings"
  ON public.app_settings FOR SELECT USING (true);

CREATE POLICY "Admins can manage settings"
  ON public.app_settings FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Seed row
INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 2) integration_secrets
CREATE TABLE public.integration_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL
);

ALTER TABLE public.integration_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage integration secrets"
  ON public.integration_secrets FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- 3) delivery_logs (new schema)
CREATE TABLE public.delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL,
  reminder_id uuid NULL,
  recipient text NOT NULL,
  status text NOT NULL,
  provider_response text NULL,
  error_message text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.delivery_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view delivery logs"
  ON public.delivery_logs FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert delivery logs"
  ON public.delivery_logs FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 4) audit_logs (new schema)
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NULL,
  action text NOT NULL,
  target text NULL,
  metadata jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view audit logs"
  ON public.audit_logs FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
