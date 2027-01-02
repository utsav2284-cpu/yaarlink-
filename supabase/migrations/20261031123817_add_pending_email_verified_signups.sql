alter table public.users
  add column if not exists email_verified_at timestamp;

create table if not exists public.pending_signups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  role text not null default 'brand',
  password_hash text not null,
  token_hash text not null,
  expires_at timestamp not null,
  verification_attempts integer not null default 0,
  email_send_count integer not null default 0,
  last_email_attempt_at timestamp not null default now(),
  last_email_sent_at timestamp,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now(),
  constraint pending_signups_email_key unique (email),
  constraint pending_signups_token_hash_key unique (token_hash),
  constraint pending_signups_role_check check (role in ('brand', 'creator')),
  constraint pending_signups_email_canonical_check check (
    email = lower(btrim(email))
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint pending_signups_token_hash_check check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint pending_signups_verification_attempts_check check (verification_attempts between 0 and 5),
  constraint pending_signups_email_send_count_check check (email_send_count between 0 and 5),
  constraint pending_signups_expires_after_creation_check check (expires_at > created_at)
);

create unique index if not exists pending_signups_email_lower_key
  on public.pending_signups (lower(email));
create index if not exists pending_signups_expires_at_idx
  on public.pending_signups (expires_at);

alter table public.pending_signups enable row level security;
revoke all on table public.pending_signups from public, anon, authenticated;
grant select, insert, update, delete on table public.pending_signups to yaarlink_app;
drop policy if exists yaarlink_app_all on public.pending_signups;
create policy yaarlink_app_all
  on public.pending_signups
  for all
  to yaarlink_app
  using (true)
  with check (true);

comment on table public.pending_signups is 'Short-lived signup requests held until email ownership is verified; no user account exists yet.';
comment on column public.users.email_verified_at is 'When email ownership was verified. Null for grandfathered pre-C5 accounts.';
