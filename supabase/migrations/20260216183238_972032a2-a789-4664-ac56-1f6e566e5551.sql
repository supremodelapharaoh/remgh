
-- Create delivery_logs table
CREATE TABLE public.delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id uuid REFERENCES public.reminders(id) ON DELETE SET NULL,
  owner_id uuid,
  guest_id text,
  recipient_email text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'failed')),
  provider_message_id text,
  error_message text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.delivery_logs ENABLE ROW LEVEL SECURITY;

-- Admin-only access
CREATE POLICY "Admins can view delivery logs"
  ON public.delivery_logs FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert delivery logs"
  ON public.delivery_logs FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Index for common queries
CREATE INDEX idx_delivery_logs_reminder_id ON public.delivery_logs(reminder_id);
CREATE INDEX idx_delivery_logs_status ON public.delivery_logs(status);
CREATE INDEX idx_delivery_logs_created_at ON public.delivery_logs(created_at DESC);
