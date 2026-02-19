
-- Create user_status table for disabled flag
CREATE TABLE IF NOT EXISTS public.user_status (
  user_id uuid PRIMARY KEY,
  is_disabled boolean NOT NULL DEFAULT false,
  disabled_at timestamptz,
  disabled_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_status ENABLE ROW LEVEL SECURITY;

-- Admins can manage all user statuses
CREATE POLICY "Admins can manage user_status"
  ON public.user_status FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Users can view their own status
CREATE POLICY "Users can view own status"
  ON public.user_status FOR SELECT
  USING (auth.uid() = user_id);

-- Create trigger to auto-create user_status on signup
CREATE OR REPLACE FUNCTION public.handle_new_user_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.user_status (user_id, is_disabled) VALUES (NEW.id, false)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_status
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_status();
