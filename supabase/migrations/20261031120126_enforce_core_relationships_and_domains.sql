-- Normalize stored contact/login emails before adding canonical checks.
update public.users set email = lower(btrim(email));
update public.brands set email = nullif(lower(btrim(email)), '') where email is not null;
update public.creators set email = nullif(lower(btrim(email)), '') where email is not null;
update public.campaigns set email = nullif(lower(btrim(email)), '') where email is not null;
update public.contacts set email = nullif(lower(btrim(email)), '') where email is not null;

-- Fill fields that are about to become required.
update public.brands set status = coalesce(nullif(btrim(status), ''), 'active');
update public.creators set
  platform = coalesce(nullif(btrim(platform), ''), 'Instagram'),
  followers = coalesce(followers, 0),
  category = nullif(btrim(category), ''),
  languages = coalesce(nullif(btrim(languages), ''), 'English'),
  content_types = coalesce(nullif(btrim(content_types), ''), 'Story'),
  status = coalesce(nullif(btrim(status), ''), 'pending');
update public.campaigns set
  promotion_type = coalesce(nullif(btrim(promotion_type), ''), 'Product'),
  category = nullif(btrim(category), ''),
  budget = coalesce(budget, 5000),
  language = coalesce(nullif(btrim(language), ''), 'English'),
  format = coalesce(nullif(btrim(format), ''), 'Story'),
  status = coalesce(nullif(btrim(status), ''), 'pending');
update public.applications set status = coalesce(nullif(btrim(status), ''), 'applied');
update public.contacts set kind = coalesce(nullif(btrim(kind), ''), 'brand');

-- Backfill the historical application from its authenticated creator profile.
update public.applications a
set creator_id = c.id
from public.creators c
where a.creator_id is null and a.user_id = c.user_id;

-- Compatibility/defense in depth: if an older deployed writer omits creator_id,
-- derive it from the authenticated application's user_id before the FK/NOT NULL checks.
create or replace function public.set_application_creator_id()
returns trigger
language plpgsql
as $fn$
begin
  if new.creator_id is null and new.user_id is not null then
    select c.id into new.creator_id
    from public.creators c
    where c.user_id = new.user_id;
  end if;
  return new;
end;
$fn$;
drop trigger if exists applications_set_creator_id on public.applications;
create trigger applications_set_creator_id
before insert on public.applications
for each row execute function public.set_application_creator_id();

-- Fail and roll back rather than silently deleting/repairing ambiguous orphan data.
do $$
begin
  if exists (select 1 from public.creators c left join public.users u on u.id = c.user_id where c.user_id is not null and u.id is null) then
    raise exception 'Cannot add creators.user_id FK: orphan creator profile exists';
  end if;
  if exists (select 1 from public.campaigns ca left join public.users u on u.id = ca.owner_id where ca.owner_id is not null and u.id is null) then
    raise exception 'Cannot add campaigns.owner_id FK: orphan campaign exists';
  end if;
  if exists (select 1 from public.applications a left join public.campaigns ca on ca.id = a.campaign_id where a.campaign_id is not null and ca.id is null) then
    raise exception 'Cannot add applications.campaign_id FK: orphan application exists';
  end if;
  if exists (select 1 from public.applications a left join public.users u on u.id = a.user_id where a.user_id is not null and u.id is null) then
    raise exception 'Cannot add applications.user_id FK: orphan application exists';
  end if;
  if exists (select 1 from public.applications a left join public.creators c on c.id = a.creator_id where a.creator_id is not null and c.id is null) then
    raise exception 'Cannot add applications.creator_id FK: orphan application exists';
  end if;
  if exists (select 1 from public.applications a join public.creators c on c.id = a.creator_id where c.user_id <> a.user_id) then
    raise exception 'Cannot add applications creator/user FK: creator profile does not belong to applicant';
  end if;
  if exists (select 1 from public.applications where campaign_id is null or user_id is null or creator_id is null or creator_name is null or btrim(creator_name) = '') then
    raise exception 'Cannot require application relationships: incomplete application exists';
  end if;
  if exists (select 1 from public.applications where campaign_id is not null and user_id is not null group by campaign_id, user_id having count(*) > 1) then
    raise exception 'Cannot add applications campaign/user unique constraint: duplicate application exists';
  end if;
  if exists (select 1 from public.users group by lower(email) having count(*) > 1) then
    raise exception 'Cannot add case-insensitive users.email uniqueness: duplicate email exists';
  end if;
end $$;

-- Required relationship/domain columns.
alter table public.brands alter column status set not null;
alter table public.creators
  alter column user_id set not null,
  alter column platform set not null,
  alter column followers set not null,
  alter column languages set not null,
  alter column content_types set not null,
  alter column status set not null;
alter table public.campaigns
  alter column owner_id set not null,
  alter column promotion_type set not null,
  alter column budget set not null,
  alter column language set not null,
  alter column format set not null,
  alter column status set not null;
alter table public.applications
  alter column campaign_id set not null,
  alter column user_id set not null,
  alter column creator_id set not null,
  alter column creator_name set not null,
  alter column status set not null;
alter table public.contacts alter column kind set not null;

-- Core foreign keys.
create unique index if not exists creators_id_user_id_key on public.creators (id, user_id);

alter table public.creators drop constraint if exists creators_user_id_fkey;
alter table public.creators add constraint creators_user_id_fkey foreign key (user_id) references public.users(id) on delete cascade;

alter table public.campaigns drop constraint if exists campaigns_owner_id_fkey;
alter table public.campaigns add constraint campaigns_owner_id_fkey foreign key (owner_id) references public.users(id) on delete cascade;

alter table public.applications drop constraint if exists applications_campaign_id_fkey;
alter table public.applications add constraint applications_campaign_id_fkey foreign key (campaign_id) references public.campaigns(id) on delete cascade;
alter table public.applications drop constraint if exists applications_user_id_fkey;
alter table public.applications add constraint applications_user_id_fkey foreign key (user_id) references public.users(id) on delete cascade;
alter table public.applications drop constraint if exists applications_creator_id_fkey;
alter table public.applications add constraint applications_creator_id_fkey foreign key (creator_id) references public.creators(id) on delete cascade;
alter table public.applications drop constraint if exists applications_creator_user_fkey;
alter table public.applications add constraint applications_creator_user_fkey foreign key (creator_id, user_id) references public.creators(id, user_id) on delete cascade;

alter table public.applications drop constraint if exists applications_campaign_user_unique;
alter table public.applications add constraint applications_campaign_user_unique unique (campaign_id, user_id);

-- Login-email uniqueness is case-insensitive at the database layer.
create unique index if not exists users_email_lower_key on public.users (lower(email));

-- Canonical domain checks. Stored values remain English canonical IDs.
alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check check (role in ('brand', 'creator'));
alter table public.users drop constraint if exists users_email_canonical_check;
alter table public.users add constraint users_email_canonical_check check (email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');

alter table public.brands drop constraint if exists brands_status_check;
alter table public.brands add constraint brands_status_check check (status = 'active');
alter table public.brands drop constraint if exists brands_email_canonical_check;
alter table public.brands add constraint brands_email_canonical_check check (email is null or (email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));

alter table public.creators drop constraint if exists creators_platform_check;
alter table public.creators add constraint creators_platform_check check (platform in ('Instagram', 'YouTube', 'Both', 'Other'));
alter table public.creators drop constraint if exists creators_category_check;
alter table public.creators add constraint creators_category_check check (category is null or category in ('Food & Cafe', 'Fashion & Lifestyle', 'Memes & Comedy', 'Education & Motivation', 'Tech & Apps', 'Travel & Local', 'Fitness & Health', 'Beauty & Skincare', 'Finance & Business', 'Music & Entertainment', 'Punjabi Culture', 'Other'));
alter table public.creators drop constraint if exists creators_languages_check;
alter table public.creators add constraint creators_languages_check check (languages ~ '^(English|Hindi|Punjabi|Hinglish|Bengali|Marathi|Tamil|Telugu)(, (English|Hindi|Punjabi|Hinglish|Bengali|Marathi|Tamil|Telugu))*$');
alter table public.creators drop constraint if exists creators_content_types_check;
alter table public.creators add constraint creators_content_types_check check (content_types ~ '^(Story|Reel|Post|UGC Video|YouTube Shorts|YouTube Video)(, (Story|Reel|Post|UGC Video|YouTube Shorts|YouTube Video))*$');
alter table public.creators drop constraint if exists creators_status_check;
alter table public.creators add constraint creators_status_check check (status in ('incomplete', 'pending', 'approved', 'rejected', 'suspended'));
alter table public.creators drop constraint if exists creators_verification_status_check;
alter table public.creators add constraint creators_verification_status_check check (verification_status in ('unverified', 'pending', 'verified', 'failed'));
alter table public.creators drop constraint if exists creators_followers_check;
alter table public.creators add constraint creators_followers_check check (followers between 0 and 100000000);
alter table public.creators drop constraint if exists creators_verified_followers_check;
alter table public.creators add constraint creators_verified_followers_check check (verified_followers is null or verified_followers between 0 and 100000000);
alter table public.creators drop constraint if exists creators_email_canonical_check;
alter table public.creators add constraint creators_email_canonical_check check (email is null or (email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));

alter table public.campaigns drop constraint if exists campaigns_promotion_type_check;
alter table public.campaigns add constraint campaigns_promotion_type_check check (promotion_type in ('Local Business', 'App', 'Website', 'Product', 'Creator / UGC', 'Event'));
alter table public.campaigns drop constraint if exists campaigns_category_check;
alter table public.campaigns add constraint campaigns_category_check check (category is null or category in ('Food & Cafe', 'Fashion & Lifestyle', 'Memes & Comedy', 'Education & Motivation', 'Tech & Apps', 'Travel & Local', 'Fitness & Health', 'Beauty & Skincare', 'Finance & Business', 'Music & Entertainment', 'Punjabi Culture', 'Other'));
alter table public.campaigns drop constraint if exists campaigns_language_check;
alter table public.campaigns add constraint campaigns_language_check check (language in ('English', 'Hindi', 'Punjabi', 'Hinglish', 'Bengali', 'Marathi', 'Tamil', 'Telugu'));
alter table public.campaigns drop constraint if exists campaigns_format_check;
alter table public.campaigns add constraint campaigns_format_check check (format in ('Story', 'Reel', 'Post', 'UGC Video', 'YouTube Shorts', 'YouTube Video'));
alter table public.campaigns drop constraint if exists campaigns_status_check;
alter table public.campaigns add constraint campaigns_status_check check (status in ('pending', 'open', 'rejected', 'closed'));
alter table public.campaigns drop constraint if exists campaigns_verification_status_check;
alter table public.campaigns add constraint campaigns_verification_status_check check (verification_status in ('unverified', 'pending', 'verified', 'failed'));
alter table public.campaigns drop constraint if exists campaigns_budget_check;
alter table public.campaigns add constraint campaigns_budget_check check (budget between 500 and 10000000);
alter table public.campaigns drop constraint if exists campaigns_email_canonical_check;
alter table public.campaigns add constraint campaigns_email_canonical_check check (email is null or (email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));

alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check check (status = 'applied');

alter table public.contacts drop constraint if exists contacts_kind_check;
alter table public.contacts add constraint contacts_kind_check check (kind in ('brand', 'creator', 'other'));
alter table public.contacts drop constraint if exists contacts_email_canonical_check;
alter table public.contacts add constraint contacts_email_canonical_check check (email is null or (email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));

-- Lookup indexes for owner dashboards, public/admin ordering, and applications.
create index if not exists campaigns_owner_created_idx on public.campaigns (owner_id, created_at desc);
create index if not exists campaigns_created_at_idx on public.campaigns (created_at desc);
create index if not exists creators_created_at_idx on public.creators (created_at desc);
create index if not exists applications_campaign_created_idx on public.applications (campaign_id, created_at desc);
create index if not exists applications_user_created_idx on public.applications (user_id, created_at desc);
create index if not exists applications_creator_created_idx on public.applications (creator_id, created_at desc);
create index if not exists applications_campaign_contact_idx on public.applications (campaign_id, creator_contact);
create index if not exists applications_created_at_idx on public.applications (created_at desc);
create index if not exists contacts_created_at_idx on public.contacts (created_at desc);
