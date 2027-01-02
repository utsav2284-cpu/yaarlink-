CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  phone text,
  status text DEFAULT 'active',
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brands TO yaarlink_app;

CREATE POLICY yaarlink_app_all ON public.brands
  FOR ALL TO yaarlink_app
  USING (true)
  WITH CHECK (true);

CREATE UNIQUE INDEX IF NOT EXISTS creators_user_id_unique_idx
  ON public.creators (user_id)
  WHERE user_id IS NOT NULL;

INSERT INTO public.brands (user_id, name, email, phone, status, created_at)
SELECT id, name, email, phone, 'active', created_at
FROM public.users
WHERE role = 'brand'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.creators (user_id, name, email, phone, status, created_at)
SELECT u.id, u.name, u.email, u.phone, 'incomplete', u.created_at
FROM public.users u
WHERE u.role = 'creator'
  AND NOT EXISTS (
    SELECT 1 FROM public.creators c WHERE c.user_id = u.id
  )
ON CONFLICT (user_id) WHERE user_id IS NOT NULL DO NOTHING;
