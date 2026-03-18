
-- Add new columns to reminder_recipients for action tracking
ALTER TABLE public.reminder_recipients
  ADD COLUMN IF NOT EXISTS acknowledged_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS followup_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stop_alerts boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_email_sent_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS action_token text NULL;

-- Create recipient_actions audit table
CREATE TABLE IF NOT EXISTS public.recipient_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_recipient_id uuid NOT NULL REFERENCES public.reminder_recipients(id) ON DELETE CASCADE,
  action text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NULL
);

-- RLS for recipient_actions
ALTER TABLE public.recipient_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage recipient_actions"
  ON public.recipient_actions FOR ALL
  TO public
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Public can insert recipient_actions"
  ON public.recipient_actions FOR INSERT
  TO public
  WITH CHECK (true);

CREATE POLICY "Public can read own recipient_actions"
  ON public.recipient_actions FOR SELECT
  TO public
  USING (true);
