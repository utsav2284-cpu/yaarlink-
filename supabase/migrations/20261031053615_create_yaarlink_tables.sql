CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  role text NOT NULL DEFAULT 'brand',
  password_hash text NOT NULL,
  token_version integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.creators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  name text NOT NULL,
  email text,
  phone text,
  instagram text,
  youtube text,
  profile_url text,
  platform text DEFAULT 'Instagram',
  followers integer DEFAULT 0,
  category text,
  languages text DEFAULT 'English',
  location text,
  content_types text DEFAULT 'Story',
  bio text,
  status text DEFAULT 'pending',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid,
  business_name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  title text NOT NULL,
  promotion_type text DEFAULT 'Product',
  category text,
  description text,
  budget integer DEFAULT 5000,
  location text,
  language text DEFAULT 'English',
  target_audience text,
  format text DEFAULT 'Story',
  website text,
  status text DEFAULT 'open',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid,
  user_id uuid,
  creator_id uuid,
  creator_name text,
  creator_contact text,
  message text,
  status text DEFAULT 'applied',
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  phone text,
  kind text DEFAULT 'brand',
  message text,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);

-- The app talks to Postgres directly with the database owner credentials
-- (which bypass RLS), so enabling RLS with no policies simply blocks the
-- public anon/authenticated Data API from reading these tables.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
