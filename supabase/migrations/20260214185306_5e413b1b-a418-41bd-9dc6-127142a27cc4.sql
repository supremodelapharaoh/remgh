
-- Create reminder_recipients table
CREATE TABLE public.reminder_recipients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reminder_id UUID NOT NULL REFERENCES public.reminders(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_message_id TEXT,
  sent_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add overall_status to reminders
ALTER TABLE public.reminders ADD COLUMN overall_status TEXT NOT NULL DEFAULT 'scheduled';

-- Enable RLS
ALTER TABLE public.reminder_recipients ENABLE ROW LEVEL SECURITY;

-- RLS: Users can view recipients for their own reminders
CREATE POLICY "Users can view own reminder recipients"
  ON public.reminder_recipients FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reminders r
      WHERE r.id = reminder_recipients.reminder_id AND r.user_id = auth.uid()
    )
  );

-- RLS: Admins can view all recipients
CREATE POLICY "Admins can view all recipients"
  ON public.reminder_recipients FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS: Admins can update recipients (for retry)
CREATE POLICY "Admins can update recipients"
  ON public.reminder_recipients FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS: Admins can delete recipients
CREATE POLICY "Admins can delete recipients"
  ON public.reminder_recipients FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS: Insert via service role only (edge functions), but allow authenticated users to insert for their own reminders
CREATE POLICY "Users can insert recipients for own reminders"
  ON public.reminder_recipients FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.reminders r
      WHERE r.id = reminder_recipients.reminder_id AND r.user_id = auth.uid()
    )
  );

-- Index for fast lookups
CREATE INDEX idx_reminder_recipients_reminder_id ON public.reminder_recipients(reminder_id);
CREATE INDEX idx_reminder_recipients_status ON public.reminder_recipients(status);
