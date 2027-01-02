alter table public.creators
  add column if not exists updated_at timestamp without time zone not null default now();

alter table public.campaigns
  add column if not exists updated_at timestamp without time zone not null default now();

alter table public.campaigns
  drop constraint if exists campaigns_status_check;

alter table public.campaigns
  add constraint campaigns_status_check
  check (status in ('pending', 'open', 'paused', 'rejected', 'suspended', 'closed'));

alter table public.applications
  add column if not exists decision_note text,
  add column if not exists decision_at timestamp without time zone,
  add column if not exists updated_at timestamp without time zone not null default now();

alter table public.applications
  drop constraint if exists applications_status_check;

alter table public.applications
  add constraint applications_status_check
  check (status in ('applied', 'shortlisted', 'rejected', 'hired', 'completed', 'withdrawn'));

create index if not exists applications_campaign_status_created_idx
  on public.applications (campaign_id, status, created_at desc);

create index if not exists applications_user_status_created_idx
  on public.applications (user_id, status, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  application_id uuid references public.applications(id) on delete set null,
  campaign_title text not null,
  actor_name text,
  application_status text,
  read_at timestamp without time zone,
  created_at timestamp without time zone not null default now(),
  constraint notifications_kind_check
    check (kind in ('application_received', 'application_withdrawn', 'application_status')),
  constraint notifications_application_status_check
    check (application_status is null or application_status in ('applied', 'shortlisted', 'rejected', 'hired', 'completed', 'withdrawn')),
  constraint notifications_campaign_title_check
    check (char_length(campaign_title) between 1 and 160),
  constraint notifications_actor_name_check
    check (actor_name is null or char_length(actor_name) <= 120)
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_read_created_idx
  on public.notifications (user_id, read_at, created_at desc);

alter table public.notifications enable row level security;

revoke all on table public.notifications from public, anon, authenticated;
grant select, insert, update, delete on table public.notifications to yaarlink_app;
