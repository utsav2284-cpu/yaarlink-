-- Preview-only Agency Management schema.
-- Target: Supabase Preview qwngmsedyepghskoagaj. Never apply to Production
-- dqhxgwzjwzvpqiilteld. This migration creates no users, agencies, members,
-- marketplace relationships, tokens, documents, or other business records.

do $$ begin
  if to_regclass('app_preview.brands') is null
     or to_regclass('app_preview.creators') is null
     or to_regclass('app_preview.campaigns') is null
     or to_regclass('preview.preview_creators') is null then
    raise exception 'preview_only_application_schema_required';
  end if;
  if to_regclass('public.brands') is not null
     or to_regclass('public.creators') is not null
     or to_regclass('public.campaigns') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
  if to_regprocedure('admin.has_permission(text)') is null then
    raise exception 'admin_preview_rbac_required';
  end if;
  if to_regclass('storage.buckets') is null then
    raise exception 'preview_storage_required';
  end if;
end $$;

create schema if not exists agencies;
create extension if not exists pgcrypto;

create table agencies.agencies (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_name text not null check (char_length(btrim(agency_name)) between 1 and 160),
  legal_name text,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 180),
  description text,
  website text,
  business_email text check (business_email is null or (business_email = lower(btrim(business_email)) and business_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  business_phone text,
  country text,
  state text,
  city text,
  address text,
  logo_url text,
  business_type text,
  registration_number text,
  -- Only a digest is stored. Raw tax identifiers and documents are never
  -- returned by an agency RPC or written to a public storage URL.
  tax_identifier_hash text check (tax_identifier_hash is null or tax_identifier_hash ~ '^[0-9a-f]{64}$'),
  verification_status text not null default 'pending' check (verification_status in ('pending','under_review','verified','rejected','suspended')),
  verification_status_before_suspension text check (verification_status_before_suspension in ('pending','under_review','verified','rejected','suspended')),
  account_status text not null default 'active' check (account_status in ('active','suspended','deleted')),
  onboarding_status text not null default 'draft' check (onboarding_status in ('draft','active','suspended','deleted')),
  internal_review_notes text,
  suspension_reason text,
  rejection_reason text,
  deletion_reason text,
  created_by uuid references auth.users(id) on delete set null,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  suspended_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (account_status <> 'suspended' or suspended_at is not null),
  check (account_status <> 'deleted' or deleted_at is not null),
  check (verification_status <> 'suspended' or verification_status_before_suspension is not null)
);
create index agencies_directory_created on agencies.agencies (created_at desc, id);
create index agencies_directory_verification on agencies.agencies (verification_status, account_status);

-- Agency roles are deliberately a different namespace from admin.admin_roles.
-- No permission in this catalogue is a platform administrator permission.
create table agencies.agency_roles (
  key text primary key check (key in ('owner','manager','member','viewer')),
  name text not null,
  description text,
  is_platform_role boolean not null default false check (not is_platform_role),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table agencies.agency_permissions (
  key text primary key,
  description text not null,
  is_sensitive boolean not null default false,
  created_at timestamptz not null default now()
);
create table agencies.agency_role_permissions (
  role_key text not null references agencies.agency_roles(key) on delete restrict,
  permission_key text not null references agencies.agency_permissions(key) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (role_key, permission_key)
);

insert into agencies.agency_roles (key, name, description) values
  ('owner', 'Agency owner', 'Owns the agency tenant; never grants platform-admin roles.'),
  ('manager', 'Agency manager', 'Manages agency profile, team, relationships and settings.'),
  ('member', 'Agency member', 'Reads agency operational data and manages assigned work.'),
  ('viewer', 'Agency viewer', 'Read-only agency access.');
insert into agencies.agency_permissions (key, description, is_sensitive) values
  ('agency.profile.read', 'Read the agency profile', false),
  ('agency.profile.update', 'Update the agency profile', true),
  ('agency.members.read', 'Read agency members and invitations', true),
  ('agency.members.manage', 'Manage agency members and invitations', true),
  ('agency.relationships.read', 'Read brand, creator and campaign relationships', false),
  ('agency.relationships.manage', 'Manage agency relationships', true),
  ('agency.audit.read', 'Read agency activity and audit metadata', true),
  ('agency.documents.read', 'Read private document metadata', true),
  ('agency.documents.write', 'Register private verification documents', true),
  ('agency.ownership.transfer', 'Transfer agency ownership', true),
  ('agency.settings.manage', 'Manage non-secret agency settings', true);
insert into agencies.agency_role_permissions (role_key, permission_key)
select 'owner', key from agencies.agency_permissions;
insert into agencies.agency_role_permissions (role_key, permission_key) values
  ('manager','agency.profile.read'),('manager','agency.profile.update'),
  ('manager','agency.members.read'),('manager','agency.members.manage'),
  ('manager','agency.relationships.read'),('manager','agency.relationships.manage'),
  ('manager','agency.audit.read'),('manager','agency.documents.read'),('manager','agency.documents.write'),
  ('manager','agency.settings.manage'),
  ('member','agency.profile.read'),('member','agency.members.read'),
  ('member','agency.relationships.read'),('member','agency.documents.read'),
  ('viewer','agency.profile.read'),('viewer','agency.relationships.read');

create table agencies.agency_members (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  agency_role text not null references agencies.agency_roles(key) on delete restrict,
  membership_status text not null default 'invited' check (membership_status in ('invited','active','removed','suspended')),
  invited_by uuid references auth.users(id) on delete set null,
  joined_at timestamptz,
  removed_at timestamptz,
  removed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, user_id),
  -- Composite keys let campaign team rows prove both sides belong to one
  -- agency instead of relying only on application-layer checks.
  unique (id, agency_id),
  check (membership_status <> 'active' or joined_at is not null),
  check (membership_status <> 'removed' or removed_at is not null)
);
create index agency_members_agency on agencies.agency_members (agency_id, membership_status);
create index agency_members_user on agencies.agency_members (user_id, membership_status);

create table agencies.agency_invitations (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  invited_user_id uuid references auth.users(id) on delete restrict,
  agency_role text not null references agencies.agency_roles(key) on delete restrict,
  invited_by uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','accepted','expired','revoked')),
  -- A raw invitation token is never stored or returned. Token delivery, when
  -- enabled, supplies only its SHA-256 digest here. Identity-bound invitations
  -- have no token and require the authenticated user's verified email.
  token_hash bytea check (token_hash is null or length(token_hash) = 32),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_auth_user_id uuid references auth.users(id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at > created_at),
  check (status <> 'accepted' or accepted_at is not null),
  check (status <> 'revoked' or revoked_at is not null),
  check (token_hash is not null or invited_user_id is not null)
);
create unique index agency_invitations_pending_email on agencies.agency_invitations (agency_id, email) where status = 'pending';
create unique index agency_invitations_pending_user on agencies.agency_invitations (agency_id, invited_user_id) where status = 'pending' and invited_user_id is not null;
create index agency_invitations_agency on agencies.agency_invitations (agency_id, created_at desc);

create table agencies.agency_brand_relationships (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  brand_id uuid not null references app_preview.brands(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','active','paused','ended','rejected')),
  exclusive boolean not null default false,
  start_date date,
  end_date date,
  assigned_account_manager uuid references auth.users(id) on delete set null,
  relationship_reference text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  check (end_date is null or start_date is null or end_date >= start_date),
  unique (id, agency_id)
);
create unique index agency_brand_relationship_active on agencies.agency_brand_relationships (agency_id, brand_id) where status in ('pending','active','paused');

create table agencies.agency_creator_relationships (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  creator_id uuid not null references app_preview.creators(id) on delete restrict,
  status text not null default 'requested' check (status in ('requested','pending','approved','active','rejected','ended')),
  exclusive boolean not null default false,
  contract_start_date date,
  contract_end_date date,
  commission_rate numeric(5,2) check (commission_rate between 0 and 100),
  assigned_account_manager uuid references auth.users(id) on delete set null,
  requested_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  check (contract_end_date is null or contract_start_date is null or contract_end_date >= contract_start_date),
  unique (id, agency_id)
);
create unique index agency_creator_relationship_active on agencies.agency_creator_relationships (agency_id, creator_id) where status in ('requested','pending','approved','active');

create table agencies.agency_campaign_relationships (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  campaign_id uuid not null references app_preview.campaigns(id) on delete restrict,
  status text not null default 'assigned' check (status in ('assigned','active','paused','completed','removed')),
  responsibilities text,
  performance_visibility boolean not null default false,
  assigned_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  unique (id, agency_id)
);
create unique index agency_campaign_relationship_active on agencies.agency_campaign_relationships (agency_id, campaign_id) where status in ('assigned','active','paused');

create table agencies.agency_campaign_team_members (
  relationship_id uuid not null,
  agency_id uuid not null,
  member_id uuid not null,
  responsibilities text,
  performance_visibility boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (relationship_id, member_id),
  foreign key (relationship_id, agency_id) references agencies.agency_campaign_relationships(id, agency_id) on delete cascade,
  foreign key (member_id, agency_id) references agencies.agency_members(id, agency_id) on delete restrict
);
create index agency_campaign_team_member on agencies.agency_campaign_team_members (agency_id, member_id);

create table agencies.agency_verification_reviews (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  status text not null check (status in ('pending','under_review','verified','rejected')),
  checklist jsonb not null default '{}'::jsonb check (jsonb_typeof(checklist) = 'object'),
  reviewer uuid not null references auth.users(id) on delete restrict,
  reviewed_at timestamptz not null default now(),
  reason text,
  internal_notes text,
  created_at timestamptz not null default now()
);
create index agency_verification_reviews_agency on agencies.agency_verification_reviews (agency_id, reviewed_at desc);

create table agencies.agency_documents (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  document_type text not null check (document_type in ('registration','gst','pan','trade_license','tax_certificate','identity','ownership_proof','other')),
  -- Exact private storage object key: <agency uuid>/<filename>. No public URL.
  object_path text not null check (char_length(object_path) between 1 and 1000),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index agency_documents_agency on agencies.agency_documents (agency_id, created_at desc);

create table agencies.agency_settings (
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  key text not null check (key in ('default_currency','timezone','notifications_enabled','campaign_visibility')),
  value jsonb not null,
  updated_by uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (agency_id, key),
  check (pg_column_size(value) <= 1024)
);

-- Activity and audit are append-only. The RPC owner is the only writer; API
-- roles have no table privileges and RLS remains deny-by-default.
create table agencies.agency_activity (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default clock_timestamp()
);
create index agency_activity_agency on agencies.agency_activity (agency_id, created_at desc);

create table agencies.agency_audit_chain (
  id boolean primary key check (id),
  last_hash bytea not null default decode(repeat('00',32),'hex'),
  updated_at timestamptz not null default now()
);
insert into agencies.agency_audit_chain (id) values (true);
create table agencies.agency_audit_logs (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  agency_id uuid not null references agencies.agencies(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  outcome text not null default 'success' check (outcome in ('success','denied','failed')),
  occurred_at timestamptz not null default clock_timestamp(),
  previous_hash bytea not null check (length(previous_hash) = 32),
  row_hash bytea not null unique check (length(row_hash) = 32),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object')
);
create index agency_audit_agency on agencies.agency_audit_logs (agency_id, occurred_at desc);

create or replace function agencies.reject_append_only_mutation() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'append_only_agency_record';
end $$;
create trigger agency_activity_append_only before update or delete on agencies.agency_activity
  for each row execute function agencies.reject_append_only_mutation();
create trigger agency_audit_append_only before update or delete on agencies.agency_audit_logs
  for each row execute function agencies.reject_append_only_mutation();

create or replace function agencies.touch_updated_at() returns trigger
language plpgsql set search_path='' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger agencies_touch_updated before update on agencies.agencies
  for each row execute function agencies.touch_updated_at();
create trigger agency_members_touch_updated before update on agencies.agency_members
  for each row execute function agencies.touch_updated_at();
create trigger agency_invitations_touch_updated before update on agencies.agency_invitations
  for each row execute function agencies.touch_updated_at();
create trigger agency_brand_relationships_touch_updated before update on agencies.agency_brand_relationships
  for each row execute function agencies.touch_updated_at();
create trigger agency_creator_relationships_touch_updated before update on agencies.agency_creator_relationships
  for each row execute function agencies.touch_updated_at();
create trigger agency_campaign_relationships_touch_updated before update on agencies.agency_campaign_relationships
  for each row execute function agencies.touch_updated_at();

-- Exactly one active owner is required for every non-deleted agency. The
-- deferred check permits an atomic ownership transfer without a temporary
-- zero/multiple-owner state becoming visible at commit.
create or replace function agencies.enforce_agency_owner() returns trigger
language plpgsql set search_path='' as $$
declare
  v_agency_id uuid;
  v_owner_count integer;
begin
  if tg_op = 'DELETE' then
    v_agency_id := old.agency_id;
  else
    v_agency_id := new.agency_id;
  end if;
  if exists (select 1 from agencies.agencies where id = v_agency_id and account_status <> 'deleted') then
    select count(*)::integer into v_owner_count from agencies.agency_members
      where agency_id = v_agency_id and agency_role = 'owner' and membership_status = 'active';
    if v_owner_count <> 1 then
      raise exception 'agency_requires_exactly_one_active_owner';
    end if;
  end if;
  return null;
end $$;
create constraint trigger agency_members_one_owner
  after insert or update or delete on agencies.agency_members
  deferrable initially deferred for each row execute function agencies.enforce_agency_owner();

-- Role namespaces cannot be mixed. In particular, an agency owner/key can
-- never be inserted as a platform role assignment.
create or replace function agencies.guard_role_separation() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_table_schema = 'agencies' then
    if exists (select 1 from admin.admin_roles where key = new.key) then
      raise exception 'agency_role_conflicts_with_platform_role';
    end if;
  elsif tg_table_name = 'admin_roles' then
    if exists (select 1 from agencies.agency_roles where key = new.key) then
      raise exception 'platform_role_conflicts_with_agency_role';
    end if;
  else
    if exists (select 1 from agencies.agency_roles where key = new.role_key) then
      raise exception 'agency_roles_cannot_be_platform_assignments';
    end if;
  end if;
  return new;
end $$;
create trigger agency_roles_separate before insert or update on agencies.agency_roles
  for each row execute function agencies.guard_role_separation();
create trigger admin_roles_separate_from_agencies before insert or update on admin.admin_roles
  for each row execute function agencies.guard_role_separation();
create trigger admin_assignments_separate_from_agencies before insert or update on admin.admin_role_assignments
  for each row execute function agencies.guard_role_separation();

-- Platform RBAC additions are mediated by the existing admin.has_permission
-- function. Agency roles below never appear in admin.role_permissions.
insert into admin.admin_permissions (key, module, description, is_sensitive) values
  ('agencies.read','agencies','Read agency directory and profiles',false),
  ('agencies.create','agencies','Create agencies',true),
  ('agencies.update','agencies','Update agency profiles',true),
  ('agencies.verify','agencies','Verify or reject agencies',true),
  ('agencies.suspend','agencies','Suspend or reactivate agencies',true),
  ('agencies.delete','agencies','Soft-delete agencies',true),
  ('agencies.members.read','agencies','Read agency team and invitations',true),
  ('agencies.members.manage','agencies','Manage agency team and invitations',true),
  ('agencies.relationships.read','agencies','Read agency relationships',false),
  ('agencies.relationships.manage','agencies','Manage agency relationships',true),
  ('agencies.audit.read','agencies','Read agency activity and audit',true),
  ('agencies.moderate','agencies','Moderate agencies',true),
  ('agencies.ownership.transfer','agencies','Transfer agency ownership',true),
  ('agencies.documents.read','agencies','Read private agency document metadata',true),
  ('agencies.documents.manage','agencies','Register private agency documents',true),
  ('agencies.settings.manage','agencies','Manage agency settings',true)
on conflict (key) do update set module = excluded.module, description = excluded.description, is_sensitive = excluded.is_sensitive;
insert into admin.role_permissions (role_key, permission_key)
select 'super_admin', key from admin.admin_permissions where key like 'agencies.%'
on conflict do nothing;
insert into admin.role_permissions (role_key, permission_key) values
  ('admin','agencies.read'),('admin','agencies.create'),('admin','agencies.update'),
  ('admin','agencies.members.read'),('admin','agencies.members.manage'),
  ('admin','agencies.relationships.read'),('admin','agencies.relationships.manage'),
  ('admin','agencies.audit.read'),('admin','agencies.settings.manage'),('admin','agencies.documents.read'),
  ('auditor','agencies.read'),('auditor','agencies.members.read'),
  ('auditor','agencies.relationships.read'),('auditor','agencies.audit.read'),('auditor','agencies.documents.read'),
  ('support','agencies.read'),('support','agencies.members.read'),('support','agencies.relationships.read'),
  ('moderator','agencies.read'),('moderator','agencies.relationships.read'),('moderator','agencies.moderate')
on conflict do nothing;

-- Internal helpers are SECURITY DEFINER with an empty search_path. They are
-- revoked from API roles; only the reviewed admin RPC entry points are granted
-- execute in the following migration.
create or replace function agencies.has_secure_session() returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null
    and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
    and admin.has_verified_totp_factor()
    and exists (
      select 1 from auth.sessions s
      where s.user_id = auth.uid()
        and s.id = nullif(auth.jwt()->>'session_id','')::uuid
        and s.aal = 'aal2'
        and s.not_after > now()
    );
$$;

-- Narrow secure-session predicate for the HTTP composition layer. It does not
-- grant a platform role or prove membership in any particular agency; the
-- mediated agency RPCs perform that separate authorization decision.
create or replace function admin.agency_session_authorized() returns boolean
language sql stable security definer set search_path='' as $$
  select agencies.has_secure_session();
$$;
revoke all on function admin.agency_session_authorized() from public,anon,authenticated,service_role;
grant execute on function admin.agency_session_authorized() to authenticated;

create or replace function agencies.has_agency_permission(p_agency_id uuid, p_permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select p_agency_id is not null and p_permission is not null and agencies.has_secure_session()
    and exists (
      select 1 from agencies.agency_members m
      join agencies.agency_role_permissions rp on rp.role_key = m.agency_role
      where m.agency_id = p_agency_id and m.user_id = auth.uid()
        and m.membership_status = 'active' and rp.permission_key = p_permission
    );
$$;
create or replace function agencies.authorize_agency(p_agency_id uuid, p_platform_permission text, p_agency_permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select (p_platform_permission is not null and admin.has_permission(p_platform_permission))
    or agencies.has_agency_permission(p_agency_id, p_agency_permission);
$$;

-- Directory visibility is deliberately separate from platform RBAC. A platform
-- reader can see the directory; an agency member can see only a non-deleted
-- agency for which the active membership grants profile read.
create or replace function agencies.can_read_agency(p_agency_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from agencies.agencies a
    where a.id = p_agency_id and (
      admin.has_permission('agencies.read')
      or (a.account_status <> 'deleted' and agencies.has_agency_permission(p_agency_id, 'agency.profile.read'))
    )
  );
$$;

-- True when at least one visible agency grants the requested operation. This
-- is used only for directory capability hints; every mutation repeats its own
-- authorization check against the actual target.
create or replace function agencies.any_agency_permission(p_platform_permission text, p_agency_permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from agencies.agencies a
    where a.account_status <> 'deleted' and (
      admin.has_permission(p_platform_permission)
      or agencies.has_agency_permission(a.id, p_agency_permission)
    )
  );
$$;
revoke all on function agencies.can_read_agency(uuid),agencies.any_agency_permission(text,text) from public,anon,authenticated,service_role;

create or replace function agencies.assert_agency_active(p_agency_id uuid) returns void
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists (select 1 from agencies.agencies where id = p_agency_id) then
    raise exception 'agency_not_found';
  end if;
  if not exists (select 1 from agencies.agencies where id = p_agency_id and account_status = 'active') then
    raise exception 'agency_suspended';
  end if;
end $$;
create or replace function agencies.payload_text(p_payload jsonb, p_key text, p_max integer, p_required boolean default false) returns text
language plpgsql stable set search_path='' as $$
declare v_value text;
begin
  if p_payload is null or not (p_payload ? p_key) then
    if p_required then raise exception 'validation_failed'; end if;
    return null;
  end if;
  if p_payload->p_key = 'null'::jsonb then
    if p_required then raise exception 'validation_failed'; end if;
    return null;
  end if;
  if jsonb_typeof(p_payload->p_key) <> 'string' then raise exception 'validation_failed'; end if;
  v_value := btrim(p_payload->>p_key);
  if char_length(v_value) > p_max or (p_required and v_value = '') then raise exception 'validation_failed'; end if;
  return v_value;
end $$;
create or replace function agencies.payload_uuid(p_payload jsonb, p_key text) returns uuid
language plpgsql stable set search_path='' as $$
begin
  if p_payload is null or not (p_payload ? p_key) or p_payload->>p_key is null or btrim(p_payload->>p_key) = '' then return null; end if;
  if jsonb_typeof(p_payload->p_key) <> 'string' then raise exception 'invalid_id'; end if;
  begin
    return (p_payload->>p_key)::uuid;
  exception when invalid_text_representation then
    raise exception 'invalid_id';
  end;
end $$;
create or replace function agencies.payload_boolean(p_payload jsonb, p_key text) returns boolean
language plpgsql stable set search_path='' as $$
declare v_value text;
begin
  if p_payload is null or not (p_payload ? p_key) or p_payload->p_key = 'null'::jsonb then return null; end if;
  if jsonb_typeof(p_payload->p_key) = 'boolean' then return (p_payload->>p_key)::boolean; end if;
  if jsonb_typeof(p_payload->p_key) <> 'string' then raise exception 'validation_failed'; end if;
  v_value := lower(btrim(p_payload->>p_key));
  if v_value not in ('true','false') then raise exception 'validation_failed'; end if;
  return v_value = 'true';
end $$;

create or replace function agencies.append_agency_audit(p_agency_id uuid, p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  v_id uuid := pg_catalog.gen_random_uuid();
  v_previous bytea;
  v_hash bytea;
  v_actor uuid := auth.uid();
  v_occurred timestamptz := clock_timestamp();
begin
  if p_agency_id is null or p_action is null or p_entity_type is null then raise exception 'invalid_audit_event'; end if;
  perform pg_advisory_xact_lock(727002);
  select last_hash into v_previous from agencies.agency_audit_chain where id = true for update;
  v_hash := extensions.digest(
    coalesce(v_previous, decode(repeat('00',32),'hex'))
    || v_id::text::bytea || p_agency_id::text::bytea
    || coalesce(v_actor::text,'')::bytea || p_action::bytea
    || p_entity_type::bytea || coalesce(p_entity_id,'')::bytea
    || v_occurred::text::bytea || coalesce(p_metadata,'{}'::jsonb)::text::bytea,
    'sha256'
  );
  insert into agencies.agency_audit_logs (
    id, agency_id, actor_user_id, action, resource_type, resource_id,
    occurred_at, previous_hash, row_hash, metadata
  ) values (
    v_id, p_agency_id, v_actor, p_action, p_entity_type, p_entity_id,
    v_occurred, coalesce(v_previous, decode(repeat('00',32),'hex')), v_hash, coalesce(p_metadata,'{}'::jsonb)
  );
  update agencies.agency_audit_chain set last_hash = v_hash, updated_at = v_occurred where id = true;
  return v_id;
end $$;
create or replace function agencies.record_agency_event(p_agency_id uuid, p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into agencies.agency_activity (agency_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (p_agency_id, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata,'{}'::jsonb));
  perform agencies.append_agency_audit(p_agency_id, p_action, p_entity_type, p_entity_id, p_metadata);
end $$;

-- A private bucket is required for verification evidence. No storage policy
-- grants public or browser access to this bucket; document registration is a
-- mediated RPC and object keys are never converted into public URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agency-verification','agency-verification',false,10485760,array['application/pdf','image/png','image/jpeg'])
on conflict (id) do nothing;
do $$ begin
  if exists (select 1 from storage.buckets where id = 'agency-verification' and public) then
    raise exception 'agency_verification_bucket_must_be_private';
  end if;
end $$;

-- Enable RLS on every agency table and remove every direct API-role privilege.
-- The RPC owner bypasses RLS only after repeating its authorization checks.
do $$ declare v_table regclass; begin
  for v_table in
    select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'agencies' and c.relkind in ('r','v','m')
  loop
    execute format('alter table %s enable row level security', v_table);
  end loop;
end $$;
revoke all on all tables in schema agencies from public, anon, authenticated, service_role;
revoke all on all sequences in schema agencies from public, anon, authenticated, service_role;
revoke all on all functions in schema agencies from public, anon, authenticated, service_role;
revoke usage on schema agencies from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
