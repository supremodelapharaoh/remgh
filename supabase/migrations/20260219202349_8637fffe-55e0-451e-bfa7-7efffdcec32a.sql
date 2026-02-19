
-- Rename 'paid' plans to 'premium'
UPDATE public.user_plans SET plan = 'premium' WHERE plan = 'paid';

-- Update default to stay 'free' (already is, just ensure)
ALTER TABLE public.user_plans ALTER COLUMN plan SET DEFAULT 'free';
