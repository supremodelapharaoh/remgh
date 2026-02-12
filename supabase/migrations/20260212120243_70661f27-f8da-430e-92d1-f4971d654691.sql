
-- Make user_id nullable for guest reminders
ALTER TABLE public.reminders ALTER COLUMN user_id DROP NOT NULL;

-- Add policy for guest users to insert reminders without auth
CREATE POLICY "Anyone can create reminders"
ON public.reminders
FOR INSERT
WITH CHECK (true);

-- Drop the old insert policy that required auth
DROP POLICY IF EXISTS "Users can create their own reminders" ON public.reminders;
