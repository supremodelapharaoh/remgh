
-- Add phone_number column
ALTER TABLE public.profiles ADD COLUMN phone_number text;

-- Set unique placeholders for existing rows
UPDATE public.profiles SET phone_number = 'unknown_' || id::text;

-- Make it NOT NULL
ALTER TABLE public.profiles ALTER COLUMN phone_number SET NOT NULL;

-- Add unique constraint
ALTER TABLE public.profiles ADD CONSTRAINT profiles_phone_number_unique UNIQUE (phone_number);

-- Rename display_name to full_name
ALTER TABLE public.profiles RENAME COLUMN display_name TO full_name;

-- Update trigger function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone_number, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'phone_number', 'unknown_' || NEW.id::text),
    COALESCE(NEW.raw_user_meta_data->>'full_name', '')
  );
  RETURN NEW;
END;
$$;
