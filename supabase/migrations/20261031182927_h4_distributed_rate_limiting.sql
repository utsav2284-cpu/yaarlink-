create table if not exists public.rate_limit_buckets (
  key_hash text primary key,
  count integer not null default 0,
  window_started_at timestamp without time zone not null default now(),
  expires_at timestamp without time zone not null,
  updated_at timestamp without time zone not null default now(),
  constraint rate_limit_buckets_key_hash_check check (key_hash ~ '^[0-9a-f]{64}$'),
  constraint rate_limit_buckets_count_check check (count between 0 and 1000000),
  constraint rate_limit_buckets_window_check check (expires_at > window_started_at)
);

create index if not exists rate_limit_buckets_expires_at_idx
  on public.rate_limit_buckets (expires_at);

create table if not exists public.auth_failure_lockouts (
  key_hash text primary key,
  failure_count integer not null default 0,
  first_failed_at timestamp without time zone not null default now(),
  last_failed_at timestamp without time zone not null default now(),
  locked_until timestamp without time zone,
  expires_at timestamp without time zone not null,
  updated_at timestamp without time zone not null default now(),
  constraint auth_failure_lockouts_key_hash_check check (key_hash ~ '^[0-9a-f]{64}$'),
  constraint auth_failure_lockouts_count_check check (failure_count between 0 and 1000000),
  constraint auth_failure_lockouts_age_check check (last_failed_at >= first_failed_at and expires_at > last_failed_at),
  constraint auth_failure_lockouts_locked_until_check check (locked_until is null or locked_until >= first_failed_at)
);

create index if not exists auth_failure_lockouts_expires_at_idx
  on public.auth_failure_lockouts (expires_at);

create index if not exists auth_failure_lockouts_locked_until_idx
  on public.auth_failure_lockouts (locked_until);

alter table public.rate_limit_buckets enable row level security;
alter table public.auth_failure_lockouts enable row level security;

revoke all on table public.rate_limit_buckets from anon, authenticated;
revoke all on table public.auth_failure_lockouts from anon, authenticated;
