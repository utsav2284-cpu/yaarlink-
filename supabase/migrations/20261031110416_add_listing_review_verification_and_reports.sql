alter table public.creators
  add column if not exists verification_code text,
  add column if not exists verification_status text not null default 'unverified',
  add column if not exists verified_followers integer,
  add column if not exists moderation_note text,
  add column if not exists reviewed_at timestamp;

alter table public.campaigns
  add column if not exists verification_code text,
  add column if not exists verification_status text not null default 'unverified',
  add column if not exists moderation_note text,
  add column if not exists reviewed_at timestamp;

alter table public.campaigns alter column status set default 'pending';

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null,
  target_id uuid not null,
  reporter_user_id uuid references public.users(id) on delete set null,
  reporter_name text,
  reporter_contact text,
  reason text not null,
  details text,
  status text not null default 'open',
  admin_note text,
  created_at timestamp not null default now(),
  resolved_at timestamp,
  constraint reports_target_type_check check (target_type in ('campaign', 'creator')),
  constraint reports_reason_check check (reason in ('impersonation', 'scam', 'spam', 'incorrect-info', 'other')),
  constraint reports_status_check check (status in ('open', 'resolved', 'dismissed'))
);

-- No pre-existing listing went through the new ownership review, so completed
-- legacy rows return to private pending review instead of staying public.
update public.creators
set
  status = case
    when lower(trim(coalesce(status, ''))) in ('incomplete', 'rejected', 'suspended') then lower(trim(status))
    else 'pending'
  end,
  verification_status = case
    when lower(trim(coalesce(status, ''))) in ('rejected', 'suspended') then 'failed'
    when lower(trim(coalesce(status, ''))) = 'incomplete' then 'unverified'
    else 'pending'
  end,
  verified_followers = null;

update public.campaigns
set
  status = case
    when lower(trim(coalesce(status, ''))) in ('rejected', 'closed') then lower(trim(status))
    else 'pending'
  end,
  verification_status = case
    when lower(trim(coalesce(status, ''))) = 'rejected' then 'failed'
    when lower(trim(coalesce(status, ''))) = 'closed' then coalesce(verification_status, 'failed')
    else 'pending'
  end;

update public.creators
set verification_code = 'YL-' || upper(substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 8))
where status <> 'incomplete'
  and (verification_code is null or trim(verification_code) = '');

update public.campaigns
set verification_code = 'YL-' || upper(substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 8))
where verification_code is null or trim(verification_code) = '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'creators_status_check' and conrelid = 'public.creators'::regclass
  ) then
    alter table public.creators add constraint creators_status_check
      check (status is null or status in ('incomplete', 'pending', 'approved', 'rejected', 'suspended'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'creators_verification_status_check' and conrelid = 'public.creators'::regclass
  ) then
    alter table public.creators add constraint creators_verification_status_check
      check (verification_status in ('unverified', 'pending', 'verified', 'failed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'creators_verified_followers_check' and conrelid = 'public.creators'::regclass
  ) then
    alter table public.creators add constraint creators_verified_followers_check
      check (verified_followers is null or (verified_followers >= 0 and verified_followers <= 100000000));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'campaigns_status_check' and conrelid = 'public.campaigns'::regclass
  ) then
    alter table public.campaigns add constraint campaigns_status_check
      check (status is null or status in ('pending', 'open', 'rejected', 'closed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'campaigns_verification_status_check' and conrelid = 'public.campaigns'::regclass
  ) then
    alter table public.campaigns add constraint campaigns_verification_status_check
      check (verification_status in ('unverified', 'pending', 'verified', 'failed'));
  end if;
end $$;

create index if not exists creators_public_review_idx
  on public.creators (status, verification_status, created_at desc);
create index if not exists campaigns_public_review_idx
  on public.campaigns (status, verification_status, created_at desc);
create index if not exists reports_target_status_idx
  on public.reports (target_type, target_id, status);
create index if not exists reports_status_created_idx
  on public.reports (status, created_at desc);
create index if not exists reports_reporter_user_idx
  on public.reports (reporter_user_id);

alter table public.reports enable row level security;
grant select, insert, update, delete on public.reports to yaarlink_app;
drop policy if exists yaarlink_app_all on public.reports;
create policy yaarlink_app_all on public.reports
  for all to yaarlink_app using (true) with check (true);
