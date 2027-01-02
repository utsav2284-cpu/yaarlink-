-- CANDIDATE ONLY. Not deployed to Production.
-- Production migration 0004: Agency Management backend.
-- Ported from the separately tested Preview agency implementation. Apply only
-- after isolated replay, code review, postflight checks and explicit approval.
-- Existing public marketplace records are referenced by FK; none are copied,
-- modified or automatically assigned to an agency.

-- Production Agency Management schema.
-- Target: Supabase Production dqhxgwzjwzvpqiilteld. Do not apply to Preview
-- qwngmsedyepghskoagaj. This migration creates schema objects only; it does
-- not create agency, user, membership, relationship, token or document records.

do $$ begin
  if to_regclass('public.brands') is null
     or to_regclass('public.creators') is null
     or to_regclass('public.campaigns') is null
     or to_regclass('public.applications') is null then
    raise exception 'production_marketplace_schema_required';
  end if;
  if to_regprocedure('admin.has_permission(text)') is null
     or to_regprocedure('admin.has_verified_totp_factor()') is null then
    raise exception 'production_admin_rbac_required';
  end if;
  if to_regclass('admin.admin_roles') is null
     or to_regclass('admin.admin_permissions') is null
     or to_regclass('admin.role_permissions') is null
     or to_regclass('admin.admin_role_assignments') is null then
    raise exception 'production_admin_rbac_tables_required';
  end if;
  if to_regclass('auth.sessions') is null
     or (select count(*) from information_schema.columns
         where table_schema='auth' and table_name='sessions'
           and column_name in ('id','user_id','aal','not_after')) <> 4 then
    raise exception 'production_auth_sessions_schema_required';
  end if;
  if (select count(*) from admin.admin_roles where key in ('super_admin','admin','moderator','support','auditor')) <> 5 then
    raise exception 'production_admin_roles_incomplete';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'production_storage_required';
  end if;
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='storage' and c.relname='objects' and c.relkind='r' and c.relrowsecurity
  ) then
    raise exception 'production_storage_rls_required';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname in ('agency_verification_objects_upload','agency_verification_objects_read','agency_verification_objects_delete')
  ) then
    raise exception 'agency_storage_policy_already_exists';
  end if;
  if to_regnamespace('agencies') is not null then
    raise exception 'agency_schema_already_installed';
  end if;
  if exists (select 1 from storage.buckets where id='agency-verification') then
    raise exception 'agency_verification_bucket_already_exists';
  end if;
  if to_regprocedure('public.production_admin_agency_session_authorized()') is not null
     or to_regprocedure('public.production_admin_agency_directory(jsonb)') is not null
     or to_regprocedure('public.production_admin_agency_details(uuid)') is not null
     or to_regprocedure('public.production_admin_agency_mutate(text,jsonb)') is not null
     or to_regprocedure('public.production_admin_agency_relationship_mutate(text,text,jsonb)') is not null
     or to_regprocedure('public.production_admin_agency_accept_invitation(uuid,bytea)') is not null
     or to_regprocedure('public.production_admin_agency_register_document(jsonb)') is not null
     or to_regprocedure('public.production_admin_agency_storage_allowed(text,text)') is not null then
    raise exception 'production_agency_rpc_already_exists';
  end if;
end $$;

create schema agencies;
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
  brand_id uuid not null references public.brands(id) on delete restrict,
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
  creator_id uuid not null references public.creators(id) on delete restrict,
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
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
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
  -- Match the isolated agency module's authorization contract: verify the
  -- actual current Auth session, AAL2 and verified TOTP. Platform permission
  -- checks independently re-validate the admin session registry.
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


-- Production mediated Agency Management reads.
-- No agency table is exposed to PostgREST. These functions repeat live RBAC,
-- AAL2/MFA and tenant-membership checks on every call.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_members') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('public.brands') is null or to_regclass('public.creators') is null or to_regclass('public.campaigns') is null then
    raise exception 'production_marketplace_schema_required';
  end if;
end $$;

create or replace function admin.agency_directory(p_filters jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_query text;
  v_status text;
  v_verification text;
  v_sort text;
  v_from timestamptz;
  v_to timestamptz;
  v_limit integer;
  v_offset integer;
  v_limit_text text;
  v_offset_text text;
  v_total integer;
  v_rows jsonb;
  v_metrics jsonb;
  v_capabilities jsonb;
begin
  if p_filters is null then p_filters := '{}'::jsonb; end if;
  if jsonb_typeof(p_filters) <> 'object' then raise exception 'invalid_agency_filters'; end if;
  if not agencies.has_secure_session() then raise exception 'not_authorized'; end if;
  if not admin.has_permission('agencies.read')
     and not exists (select 1 from agencies.agency_members where user_id = auth.uid() and membership_status = 'active') then
    raise exception 'not_authorized';
  end if;

  v_query := agencies.payload_text(p_filters, 'q', 120, false);
  v_status := coalesce(agencies.payload_text(p_filters, 'status', 30, false), '');
  v_verification := coalesce(agencies.payload_text(p_filters, 'verification', 30, false), '');
  v_sort := coalesce(agencies.payload_text(p_filters, 'sort', 40, false), 'created_desc');
  if v_status <> '' and v_status not in ('active','suspended','deleted') then raise exception 'invalid_agency_status'; end if;
  if v_verification <> '' and v_verification not in ('pending','under_review','verified','rejected','suspended') then raise exception 'invalid_agency_verification_status'; end if;
  if v_sort not in ('created_desc','created_asc','name_asc','name_desc','verification_asc') then raise exception 'invalid_agency_sort'; end if;

  v_limit_text := coalesce(nullif(p_filters->>'limit',''), '20');
  v_offset_text := coalesce(nullif(p_filters->>'offset',''), '0');
  if v_limit_text !~ '^[0-9]{1,5}$' or v_offset_text !~ '^[0-9]{1,6}$' then raise exception 'invalid_agency_pagination'; end if;
  v_limit := v_limit_text::integer;
  v_offset := v_offset_text::integer;
  if v_limit < 1 or v_limit > 50 or v_offset > 100000 then raise exception 'invalid_agency_pagination'; end if;

  begin
    if nullif(p_filters->>'from','') is not null then v_from := (p_filters->>'from')::timestamptz; end if;
    if nullif(p_filters->>'to','') is not null then v_to := (p_filters->>'to')::timestamptz; end if;
  exception when invalid_text_representation or datetime_field_overflow then
    raise exception 'invalid_agency_date_range';
  end;
  if v_from is not null and v_to is not null and v_to < v_from then raise exception 'invalid_agency_date_range'; end if;

  -- Explicit projection: tax_identifier_hash, internal notes, settings and
  -- every other private column are absent before JSON is constructed.
  with filtered as (
    select
      a.id,a.agency_name,a.legal_name,a.slug,a.description,a.website,a.business_email,
      a.business_phone,a.country,a.state,a.city,a.business_type,a.registration_number,
      a.verification_status,a.account_status,a.onboarding_status,a.created_at,a.updated_at,
      a.verified_at,a.suspended_at,a.suspension_reason,
      (select count(*)::int from agencies.agency_members m where m.agency_id=a.id and m.membership_status='active') as member_count,
      (select count(*)::int from agencies.agency_brand_relationships r where r.agency_id=a.id and r.status in ('pending','active','paused')) as brand_count,
      (select count(*)::int from agencies.agency_creator_relationships r where r.agency_id=a.id and r.status in ('requested','pending','approved','active')) as creator_count,
      (select count(*)::int from agencies.agency_campaign_relationships r where r.agency_id=a.id and r.status in ('assigned','active','paused')) as campaign_count
    from agencies.agencies a
    where agencies.can_read_agency(a.id)
      and (
      (v_status = 'deleted' and a.account_status = 'deleted')
      or (v_status <> 'deleted' and a.account_status <> 'deleted'
          and (v_status = '' or a.account_status = v_status))
    )
      and (v_verification = '' or a.verification_status = v_verification)
      and (v_from is null or a.created_at >= v_from)
      and (v_to is null or a.created_at < v_to)
      and (v_query is null or v_query = ''
        or a.agency_name ilike '%'||v_query||'%'
        or a.legal_name ilike '%'||v_query||'%'
        or a.slug ilike '%'||v_query||'%'
        or a.business_email ilike '%'||v_query||'%'
        or a.country ilike '%'||v_query||'%'
        or a.city ilike '%'||v_query||'%')
  ), counted as (select count(*)::int as total from filtered), page as (
    select * from filtered
    order by
      case when v_sort = 'created_desc' then created_at end desc,
      case when v_sort = 'created_asc' then created_at end asc,
      case when v_sort = 'name_asc' then lower(agency_name) end asc,
      case when v_sort = 'name_desc' then lower(agency_name) end desc,
      case when v_sort = 'verification_asc' then verification_status end asc,
      id
    limit v_limit offset v_offset
  )
  select (select total from counted), coalesce((select jsonb_agg(row_to_json(page)) from page), '[]'::jsonb)
  into v_total, v_rows;

  select jsonb_build_object(
    'total_agencies',(select count(*)::int from agencies.agencies a where a.account_status <> 'deleted' and agencies.can_read_agency(a.id)),
    'active_agencies',(select count(*)::int from agencies.agencies a where a.account_status = 'active' and agencies.can_read_agency(a.id)),
    'pending_verification',(select count(*)::int from agencies.agencies a where a.account_status <> 'deleted' and a.verification_status = 'pending' and agencies.can_read_agency(a.id)),
    'verified_agencies',(select count(*)::int from agencies.agencies a where a.account_status <> 'deleted' and a.verification_status = 'verified' and agencies.can_read_agency(a.id)),
    'suspended_agencies',(select count(*)::int from agencies.agencies a where a.account_status = 'suspended' and agencies.can_read_agency(a.id)),
    'total_members',(select count(*)::int from agencies.agency_members m join agencies.agencies a on a.id=m.agency_id where m.membership_status='active' and a.account_status<>'deleted' and agencies.can_read_agency(a.id)),
    'managed_brands',(select count(*)::int from agencies.agency_brand_relationships r join agencies.agencies a on a.id=r.agency_id where r.status in ('pending','active','paused') and a.account_status<>'deleted' and agencies.can_read_agency(a.id)),
    'managed_creators',(select count(*)::int from agencies.agency_creator_relationships r join agencies.agencies a on a.id=r.agency_id where r.status in ('requested','pending','approved','active') and a.account_status<>'deleted' and agencies.can_read_agency(a.id)),
    'active_campaigns',(select count(*)::int from agencies.agency_campaign_relationships r join agencies.agencies a on a.id=r.agency_id where r.status in ('assigned','active','paused') and a.account_status<>'deleted' and agencies.can_read_agency(a.id))
  ) into v_metrics;

  select jsonb_build_object(
    'create',admin.has_permission('agencies.create'),
    'update',agencies.any_agency_permission('agencies.update','agency.profile.update'),
    'verify',admin.has_permission('agencies.verify'),
    'suspend',admin.has_permission('agencies.suspend'),
    'delete',admin.has_permission('agencies.delete'),
    'members_read',agencies.any_agency_permission('agencies.members.read','agency.members.read'),
    'members_manage',agencies.any_agency_permission('agencies.members.manage','agency.members.manage'),
    'relationships_read',agencies.any_agency_permission('agencies.relationships.read','agency.relationships.read'),
    'relationships_manage',agencies.any_agency_permission('agencies.relationships.manage','agency.relationships.manage'),
    'audit_read',agencies.any_agency_permission('agencies.audit.read','agency.audit.read'),
    'moderate',admin.has_permission('agencies.moderate'),
    'ownership_transfer',agencies.any_agency_permission('agencies.ownership.transfer','agency.ownership.transfer'),
    'documents_read',agencies.any_agency_permission('agencies.documents.read','agency.documents.read'),
    'documents_manage',agencies.any_agency_permission('agencies.documents.manage','agency.documents.write'),
    'settings_manage',agencies.any_agency_permission('agencies.settings.manage','agency.settings.manage')
  ) into v_capabilities;

  return jsonb_build_object(
    'rows',v_rows,'total',v_total,'metrics',v_metrics,'capabilities',v_capabilities,
    'limit',v_limit,'offset',v_offset,'page',floor(v_offset::numeric/v_limit)+1,
    'page_size',v_limit,'total_pages',greatest(1,ceil(v_total::numeric/v_limit))
  );
end $$;

create or replace function admin.agency_details(p_agency_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_platform_read boolean := admin.has_permission('agencies.read');
  v_agency_read boolean := agencies.has_agency_permission(p_agency_id, 'agency.profile.read');
  v_members_supported boolean;
  v_relationships_supported boolean;
  v_audit_supported boolean;
  v_verification_supported boolean;
  v_documents_supported boolean;
  v_settings_supported boolean;
  v_agency jsonb;
  v_members jsonb := '[]'::jsonb;
  v_invitations jsonb := '[]'::jsonb;
  v_roles jsonb := '[]'::jsonb;
  v_brands jsonb := '[]'::jsonb;
  v_creators jsonb := '[]'::jsonb;
  v_campaigns jsonb := '[]'::jsonb;
  v_campaign_team jsonb := '[]'::jsonb;
  v_activity jsonb := '[]'::jsonb;
  v_audit jsonb := '[]'::jsonb;
  v_reviews jsonb := '[]'::jsonb;
  v_documents jsonb := '[]'::jsonb;
  v_settings jsonb := '[]'::jsonb;
  v_capabilities jsonb;
begin
  if p_agency_id is null then raise exception 'invalid_agency_id'; end if;
  if not (v_platform_read or v_agency_read) then raise exception 'not_authorized'; end if;

  select row_to_json(q) into v_agency from (
    select a.id,a.agency_name,a.legal_name,a.slug,a.description,a.website,a.business_email,
      a.business_phone,a.country,a.state,a.city,a.address,a.logo_url,a.business_type,a.registration_number,
      a.verification_status,a.account_status,a.onboarding_status,a.created_at,a.updated_at,a.created_by,
      a.verified_by,a.verified_at,a.suspended_at,a.suspension_reason,a.rejection_reason,
      (select count(*)::int from agencies.agency_members m where m.agency_id=a.id and m.membership_status='active') as member_count,
      (select count(*)::int from agencies.agency_brand_relationships r where r.agency_id=a.id and r.status in ('pending','active','paused')) as brand_count,
      (select count(*)::int from agencies.agency_creator_relationships r where r.agency_id=a.id and r.status in ('requested','pending','approved','active')) as creator_count,
      (select count(*)::int from agencies.agency_campaign_relationships r where r.agency_id=a.id and r.status in ('assigned','active','paused')) as campaign_count
    from agencies.agencies a where a.id=p_agency_id and a.account_status<>'deleted'
  ) q;
  if v_agency is null then raise exception 'agency_not_found'; end if;

  v_members_supported := (v_platform_read and admin.has_permission('agencies.members.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.members.read');
  v_relationships_supported := (v_platform_read and admin.has_permission('agencies.relationships.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.relationships.read');
  v_audit_supported := (v_platform_read and admin.has_permission('agencies.audit.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.audit.read');
  v_verification_supported := admin.has_permission('agencies.verify') or admin.has_permission('agencies.audit.read');
  v_documents_supported := (v_platform_read and admin.has_permission('agencies.documents.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.documents.read');
  v_settings_supported := (v_platform_read and admin.has_permission('agencies.settings.manage'))
    or agencies.has_agency_permission(p_agency_id, 'agency.settings.manage');

  if v_members_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_members from (
      select m.id,m.agency_id,m.user_id,m.agency_role,m.membership_status,m.invited_by,m.joined_at,m.created_at,m.updated_at,m.removed_at,
        u.email as member_email,coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name') as member_name
      from agencies.agency_members m left join auth.users u on u.id=m.user_id
      where m.agency_id=p_agency_id order by m.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_invitations from (
      select i.id,i.agency_id,i.email,i.invited_user_id,i.agency_role,i.status,i.expires_at,
        i.accepted_at,i.revoked_at,i.created_at,i.updated_at
      from agencies.agency_invitations i where i.agency_id=p_agency_id order by i.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.key), '[]'::jsonb) into v_roles from (
      select r.key,r.name,r.description from agencies.agency_roles r order by r.key
    ) q;
  end if;

  if v_relationships_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_brands from (
      select r.id,r.agency_id,r.brand_id,b.name as brand_name,b.status as brand_status,r.status,r.exclusive,
        r.start_date,r.end_date,r.assigned_account_manager,r.relationship_reference,r.created_by,r.created_at,r.updated_at,r.ended_at
      from agencies.agency_brand_relationships r join public.brands b on b.id=r.brand_id
      where r.agency_id=p_agency_id order by r.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_creators from (
      select r.id,r.agency_id,r.creator_id,c.name as creator_name,c.status as creator_status,r.status,r.exclusive,
        r.contract_start_date,r.contract_end_date,r.commission_rate,r.assigned_account_manager,r.requested_by,
        r.reviewed_by,r.reviewed_at,r.created_at,r.updated_at,r.ended_at
      from agencies.agency_creator_relationships r join public.creators c on c.id=r.creator_id
      where r.agency_id=p_agency_id order by r.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_campaigns from (
      select r.id,r.agency_id,r.campaign_id,c.title as campaign_title,c.business_name,c.status as campaign_status,
        r.status,r.responsibilities,r.performance_visibility,r.assigned_by,r.created_at,r.updated_at,r.started_at,r.ended_at
      from agencies.agency_campaign_relationships r join public.campaigns c on c.id=r.campaign_id
      where r.agency_id=p_agency_id order by r.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_campaign_team from (
      select t.relationship_id,t.member_id,m.user_id as member_user_id,m.agency_role,t.responsibilities,
        t.performance_visibility,t.created_at
      from agencies.agency_campaign_team_members t
      join agencies.agency_members m on m.id=t.member_id and m.agency_id=t.agency_id
      where t.agency_id=p_agency_id order by t.created_at desc limit 200
    ) q;
  end if;

  if v_audit_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_activity from (
      select e.id,e.agency_id,e.actor_user_id,e.action,e.entity_type,e.entity_id,e.created_at
      from agencies.agency_activity e where e.agency_id=p_agency_id order by e.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.occurred_at desc), '[]'::jsonb) into v_audit from (
      select l.id,l.agency_id,l.actor_user_id,l.action,l.resource_type,l.resource_id,l.outcome,l.occurred_at
      from agencies.agency_audit_logs l where l.agency_id=p_agency_id order by l.occurred_at desc limit 200
    ) q;
  end if;

  if v_verification_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.reviewed_at desc), '[]'::jsonb) into v_reviews from (
      select v.id,v.agency_id,v.status,v.checklist,v.reviewer,v.reviewed_at,v.reason,v.internal_notes,v.created_at
      from agencies.agency_verification_reviews v where v.agency_id=p_agency_id order by v.reviewed_at desc limit 100
    ) q;
  end if;

  if v_documents_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_documents from (
      select d.id,d.agency_id,d.document_type,d.object_path,d.uploaded_by,d.created_at
      from agencies.agency_documents d where d.agency_id=p_agency_id order by d.created_at desc limit 100
    ) q;
  end if;

  if v_settings_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.key), '[]'::jsonb) into v_settings from (
      select s.agency_id,s.key,s.value,s.updated_by,s.updated_at
      from agencies.agency_settings s where s.agency_id=p_agency_id order by s.key
    ) q;
  end if;

  select jsonb_build_object(
    'update',agencies.authorize_agency(p_agency_id,'agencies.update','agency.profile.update'),
    'verify',admin.has_permission('agencies.verify'),
    'suspend',admin.has_permission('agencies.suspend'),
    'delete',admin.has_permission('agencies.delete'),
    'members_read',v_members_supported,
    'members_manage',agencies.authorize_agency(p_agency_id,'agencies.members.manage','agency.members.manage'),
    'relationships_read',v_relationships_supported,
    'relationships_manage',agencies.authorize_agency(p_agency_id,'agencies.relationships.manage','agency.relationships.manage'),
    'audit_read',v_audit_supported,
    'moderate',admin.has_permission('agencies.moderate'),
    'ownership_transfer',agencies.authorize_agency(p_agency_id,'agencies.ownership.transfer','agency.ownership.transfer'),
    'documents_read',v_documents_supported,
    'documents_manage',agencies.authorize_agency(p_agency_id,'agencies.documents.manage','agency.documents.write'),
    'settings_manage',v_settings_supported
  ) into v_capabilities;

  return jsonb_build_object(
    'agency',v_agency,'members',v_members,'invitations',v_invitations,'roles',v_roles,
    'brands',v_brands,'creators',v_creators,'campaigns',v_campaigns,'campaign_team',v_campaign_team,
    'activity',v_activity,'audit',v_audit,'verification_reviews',v_reviews,'documents',v_documents,
    'settings',v_settings,'capabilities',v_capabilities,'members_supported',v_members_supported,
    'relationships_supported',v_relationships_supported,'audit_supported',v_audit_supported,
    'verification_supported',v_verification_supported,'documents_supported',v_documents_supported,
    'settings_supported',v_settings_supported
  );
end $$;

revoke all on function admin.agency_directory(jsonb),admin.agency_details(uuid) from public,anon,authenticated,service_role;
grant execute on function admin.agency_directory(jsonb),admin.agency_details(uuid) to authenticated;
notify pgrst, 'reload schema';


-- Production Agency Management profile, team, moderation and settings writes.
-- Every branch repeats authorization and uses auth.uid() as the actor.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_members') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('public.brands') is null or to_regclass('public.creators') is null or to_regclass('public.campaigns') is null then
    raise exception 'production_marketplace_schema_required';
  end if;
end $$;

create or replace function agencies.assert_payload_keys(p_payload jsonb, p_allowed text[]) returns void
language plpgsql stable set search_path='' as $$
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  if exists (select 1 from jsonb_object_keys(p_payload) k where not (k = any(p_allowed))) then
    raise exception 'validation_failed';
  end if;
end $$;

create or replace function admin.agency_mutate(p_action text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_agency_id uuid;
  v_id uuid;
  v_member_id uuid;
  v_owner_id uuid;
  v_invited_user_id uuid;
  v_auth_email text;
  v_email_confirmed boolean;
  v_name text;
  v_slug text;
  v_email text;
  v_role text;
  v_reason text;
  v_notes text;
  v_decision text;
  v_current_status text;
  v_current_account text;
  v_previous_verification text;
  v_result uuid;
  v_token_hash_hex text;
  v_token_hash bytea;
  v_expires timestamptz;
  v_invitation_agency uuid;
  v_invitation_status text;
  v_settings jsonb;
  v_key text;
  v_value jsonb;
  v_updated_keys jsonb := '[]'::jsonb;
  v_owner_count integer;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  if p_action is null or p_action not in (
    'create','update','review','suspend','reactivate','delete','flag','invite','resend_invitation',
    'revoke_invitation','change_member_role','remove_member','transfer_ownership','update_settings'
  ) then raise exception 'unsupported_action'; end if;

  if p_action = 'create' then
    if not admin.has_permission('agencies.create') then raise exception 'not_authorized'; end if;
    perform agencies.assert_payload_keys(p_payload, array[
      'agencyName','legalName','slug','description','website','businessEmail','businessPhone','country','state','city',
      'address','logoUrl','businessType','registrationNumber','ownerUserId'
    ]);
    v_name := agencies.payload_text(p_payload, 'agencyName', 160, true);
    v_slug := lower(agencies.payload_text(p_payload, 'slug', 180, false));
    if v_slug is not null and v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then raise exception 'invalid_agency_slug'; end if;
    if v_slug is null or v_slug = '' then
      v_slug := trim(lower(regexp_replace(v_name, '[^a-z0-9]+', '-', 'g')), '-');
      if v_slug = '' or char_length(v_slug) > 150 then v_slug := 'agency-' || left(pg_catalog.gen_random_uuid()::text, 8); end if;
      if exists (select 1 from agencies.agencies where slug = v_slug) then v_slug := v_slug || '-' || left(pg_catalog.gen_random_uuid()::text, 8); end if;
    elsif exists (select 1 from agencies.agencies where slug = v_slug) then
      raise exception 'agency_slug_taken';
    end if;
    v_email := lower(agencies.payload_text(p_payload, 'businessEmail', 320, false));
    if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'validation_failed'; end if;
    if agencies.payload_text(p_payload, 'website', 500, false) is not null
       and agencies.payload_text(p_payload, 'website', 500, false) !~ '^https?://[^[:space:]]+$' then raise exception 'validation_failed'; end if;
    v_owner_id := agencies.payload_uuid(p_payload, 'ownerUserId');
    if v_owner_id is null then raise exception 'owner_required'; end if;
    select email_confirmed_at is not null into v_email_confirmed from auth.users where id = v_owner_id;
    if not found or not v_email_confirmed then raise exception 'invalid_owner'; end if;

    insert into agencies.agencies (
      agency_name,legal_name,slug,description,website,business_email,business_phone,country,state,city,address,
      logo_url,business_type,registration_number,created_by
    ) values (
      v_name,agencies.payload_text(p_payload,'legalName',180,false),v_slug,
      agencies.payload_text(p_payload,'description',4000,false),agencies.payload_text(p_payload,'website',500,false),v_email,
      agencies.payload_text(p_payload,'businessPhone',60,false),agencies.payload_text(p_payload,'country',100,false),
      agencies.payload_text(p_payload,'state',100,false),agencies.payload_text(p_payload,'city',100,false),
      agencies.payload_text(p_payload,'address',1000,false),agencies.payload_text(p_payload,'logoUrl',1000,false),
      agencies.payload_text(p_payload,'businessType',100,false),agencies.payload_text(p_payload,'registrationNumber',120,false),v_uid
    ) returning id into v_agency_id;
    insert into agencies.agency_members (agency_id,user_id,agency_role,membership_status,invited_by,joined_at)
    values (v_agency_id,v_owner_id,'owner','active',v_uid,now());
    perform agencies.record_agency_event(v_agency_id,'agency.created','agency',v_agency_id::text,jsonb_build_object('owner_assigned',true));
    return jsonb_build_object('id',v_agency_id,'agency_id',v_agency_id);
  end if;

  if p_action in ('update','review','suspend','reactivate','delete','flag','invite','resend_invitation','revoke_invitation','change_member_role','remove_member','transfer_ownership','update_settings') then
    v_agency_id := agencies.payload_uuid(p_payload,'agencyId');
    if v_agency_id is null then v_agency_id := agencies.payload_uuid(p_payload,'id'); end if;
    if v_agency_id is null then raise exception 'invalid_agency_id'; end if;
  end if;

  if p_action = 'update' then
    perform agencies.assert_payload_keys(p_payload, array[
      'agencyId','id','agencyName','legalName','slug','description','website','businessEmail','businessPhone','country',
      'state','city','address','logoUrl','businessType','registrationNumber'
    ]);
    if not agencies.authorize_agency(v_agency_id,'agencies.update','agency.profile.update') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    if p_payload ? 'slug' then
      v_slug := lower(agencies.payload_text(p_payload,'slug',180,true));
      if v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then raise exception 'invalid_agency_slug'; end if;
      if exists (select 1 from agencies.agencies where slug=v_slug and id<>v_agency_id) then raise exception 'agency_slug_taken'; end if;
    end if;
    v_email := lower(agencies.payload_text(p_payload,'businessEmail',320,false));
    if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'validation_failed'; end if;
    if p_payload ? 'website' and agencies.payload_text(p_payload,'website',500,false) is not null
       and agencies.payload_text(p_payload,'website',500,false) !~ '^https?://[^[:space:]]+$' then raise exception 'validation_failed'; end if;
    update agencies.agencies a set
      agency_name=case when p_payload ? 'agencyName' then agencies.payload_text(p_payload,'agencyName',160,true) else a.agency_name end,
      legal_name=case when p_payload ? 'legalName' then agencies.payload_text(p_payload,'legalName',180,false) else a.legal_name end,
      slug=case when p_payload ? 'slug' then v_slug else a.slug end,
      description=case when p_payload ? 'description' then agencies.payload_text(p_payload,'description',4000,false) else a.description end,
      website=case when p_payload ? 'website' then agencies.payload_text(p_payload,'website',500,false) else a.website end,
      business_email=case when p_payload ? 'businessEmail' then v_email else a.business_email end,
      business_phone=case when p_payload ? 'businessPhone' then agencies.payload_text(p_payload,'businessPhone',60,false) else a.business_phone end,
      country=case when p_payload ? 'country' then agencies.payload_text(p_payload,'country',100,false) else a.country end,
      state=case when p_payload ? 'state' then agencies.payload_text(p_payload,'state',100,false) else a.state end,
      city=case when p_payload ? 'city' then agencies.payload_text(p_payload,'city',100,false) else a.city end,
      address=case when p_payload ? 'address' then agencies.payload_text(p_payload,'address',1000,false) else a.address end,
      logo_url=case when p_payload ? 'logoUrl' then agencies.payload_text(p_payload,'logoUrl',1000,false) else a.logo_url end,
      business_type=case when p_payload ? 'businessType' then agencies.payload_text(p_payload,'businessType',100,false) else a.business_type end,
      registration_number=case when p_payload ? 'registrationNumber' then agencies.payload_text(p_payload,'registrationNumber',120,false) else a.registration_number end
    where a.id=v_agency_id returning id into v_result;
    if v_result is null then raise exception 'agency_not_found'; end if;
    perform agencies.record_agency_event(v_agency_id,'agency.updated','agency',v_agency_id::text,jsonb_build_object('profile_update',true));
    return jsonb_build_object('id',v_agency_id,'updated',true);
  end if;

  if p_action = 'review' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','decision','reason','internalNotes','checklist']);
    if not admin.has_permission('agencies.verify') then raise exception 'not_authorized'; end if;
    select verification_status,account_status into v_current_status,v_current_account from agencies.agencies where id=v_agency_id for update;
    if not found then raise exception 'agency_not_found'; end if;
    if v_current_account <> 'active' then raise exception 'agency_suspended'; end if;
    v_decision := agencies.payload_text(p_payload,'decision',30,true);
    if v_decision not in ('pending','under_review','verified','rejected') then raise exception 'invalid_verification_decision'; end if;
    v_reason := agencies.payload_text(p_payload,'reason',2000,false);
    if v_decision = 'rejected' and v_reason is null then raise exception 'reason_required'; end if;
    v_notes := agencies.payload_text(p_payload,'internalNotes',4000,false);
    if p_payload ? 'checklist' and (p_payload->'checklist' is null or jsonb_typeof(p_payload->'checklist') <> 'object' or pg_column_size(p_payload->'checklist') > 8192) then
      raise exception 'invalid_checklist';
    end if;
    update agencies.agencies set
      verification_status=v_decision,
      verified_by=case when v_decision='verified' then v_uid else null end,
      verified_at=case when v_decision='verified' then now() else null end,
      rejection_reason=case when v_decision='rejected' then v_reason else null end,
      internal_review_notes=case when p_payload ? 'internalNotes' then v_notes else internal_review_notes end
    where id=v_agency_id;
    insert into agencies.agency_verification_reviews (agency_id,status,checklist,reviewer,reviewed_at,reason,internal_notes)
    values (v_agency_id,v_decision,coalesce(p_payload->'checklist','{}'::jsonb),v_uid,now(),v_reason,v_notes);
    perform agencies.record_agency_event(v_agency_id,'agency.verification.'||v_decision,'agency',v_agency_id::text,jsonb_build_object('decision',v_decision));
    return jsonb_build_object('id',v_agency_id,'verification_status',v_decision);
  end if;

  if p_action in ('suspend','reactivate') then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','reason']);
    if not admin.has_permission('agencies.suspend') then raise exception 'not_authorized'; end if;
    select account_status,verification_status into v_current_account,v_current_status from agencies.agencies where id=v_agency_id for update;
    if not found then raise exception 'agency_not_found'; end if;
    if p_action = 'suspend' then
      if v_current_account <> 'active' then raise exception 'invalid_agency_transition'; end if;
      v_reason := agencies.payload_text(p_payload,'reason',2000,true);
      update agencies.agencies set
        account_status='suspended',onboarding_status='suspended',suspended_at=now(),suspension_reason=v_reason,
        verification_status_before_suspension=case when verification_status='suspended' then verification_status_before_suspension else verification_status end,
        verification_status='suspended'
      where id=v_agency_id;
      perform agencies.record_agency_event(v_agency_id,'agency.suspended','agency',v_agency_id::text,'{}'::jsonb);
    else
      if v_current_account <> 'suspended' then raise exception 'invalid_agency_transition'; end if;
      select verification_status_before_suspension into v_previous_verification from agencies.agencies where id=v_agency_id;
      update agencies.agencies set
        account_status='active',onboarding_status='active',suspended_at=null,suspension_reason=null,
        verification_status=coalesce(v_previous_verification,'pending'),verification_status_before_suspension=null
      where id=v_agency_id;
      perform agencies.record_agency_event(v_agency_id,'agency.reactivated','agency',v_agency_id::text,'{}'::jsonb);
    end if;
    return jsonb_build_object('id',v_agency_id,'account_status',case when p_action='suspend' then 'suspended' else 'active' end);
  end if;

  if p_action = 'delete' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','reason']);
    if not admin.has_permission('agencies.delete') then raise exception 'not_authorized'; end if;
    v_reason := agencies.payload_text(p_payload,'reason',2000,false);
    update agencies.agencies set
      account_status='deleted',onboarding_status='deleted',deleted_at=now(),deletion_reason=v_reason,
      verification_status=case when verification_status='suspended' then coalesce(verification_status_before_suspension,'pending') else verification_status end,
      verification_status_before_suspension=null
    where id=v_agency_id and account_status<>'deleted' returning id into v_result;
    if v_result is null then raise exception 'agency_not_found_or_deleted'; end if;
    perform agencies.record_agency_event(v_agency_id,'agency.soft_deleted','agency',v_agency_id::text,'{}'::jsonb);
    return jsonb_build_object('id',v_agency_id,'deleted',true);
  end if;

  if p_action = 'flag' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','reason']);
    if not admin.has_permission('agencies.moderate') then raise exception 'not_authorized'; end if;
    v_reason := agencies.payload_text(p_payload,'reason',2000,true);
    perform agencies.assert_agency_active(v_agency_id);
    perform agencies.record_agency_event(v_agency_id,'agency.flagged','agency',v_agency_id::text,jsonb_build_object('reason',v_reason));
    return jsonb_build_object('id',v_agency_id,'flagged',true);
  end if;

  if p_action = 'invite' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','email','userId','role','tokenHash','expiresAt']);
    if not agencies.authorize_agency(v_agency_id,'agencies.members.manage','agency.members.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    v_email := lower(agencies.payload_text(p_payload,'email',320,true));
    if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'validation_failed'; end if;
    v_role := agencies.payload_text(p_payload,'role',80,true);
    if v_role = 'owner' then raise exception 'owner_must_be_existing_member'; end if;
    if not exists (select 1 from agencies.agency_roles where key=v_role) then raise exception 'invalid_agency_role'; end if;
    v_invited_user_id := agencies.payload_uuid(p_payload,'userId');
    if v_invited_user_id is not null then
      select lower(email),email_confirmed_at is not null into v_auth_email,v_email_confirmed from auth.users where id=v_invited_user_id;
      if not found or not v_email_confirmed then raise exception 'invitee_email_unverified'; end if;
      if v_auth_email <> v_email then raise exception 'invitation_identity_mismatch'; end if;
    else
      select id,email_confirmed_at is not null into v_invited_user_id,v_email_confirmed from auth.users where lower(email)=v_email limit 1;
      if found and not v_email_confirmed then raise exception 'invitee_email_unverified'; end if;
    end if;
    v_token_hash_hex := agencies.payload_text(p_payload,'tokenHash',64,false);
    if v_token_hash_hex is not null then
      if v_token_hash_hex !~ '^[0-9a-fA-F]{64}$' then raise exception 'invalid_invitation_token'; end if;
      v_token_hash := decode(v_token_hash_hex,'hex');
    end if;
    if v_invited_user_id is null then raise exception 'invitee_auth_user_required'; end if;
    if v_invited_user_id is not null and exists (select 1 from agencies.agency_members where agency_id=v_agency_id and user_id=v_invited_user_id and membership_status='active') then
      raise exception 'duplicate_membership';
    end if;
    if exists (select 1 from agencies.agency_invitations where agency_id=v_agency_id and status='pending' and (email=v_email or (invited_user_id is not null and invited_user_id=v_invited_user_id))) then
      raise exception 'duplicate_active_invitation';
    end if;
    v_expires := now() + interval '7 days';
    if nullif(p_payload->>'expiresAt','') is not null then
      begin v_expires := (p_payload->>'expiresAt')::timestamptz;
      exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_invitation_expiry'; end;
      if v_expires <= now() or v_expires > now() + interval '30 days' then raise exception 'invalid_invitation_expiry'; end if;
    end if;
    insert into agencies.agency_invitations (agency_id,email,invited_user_id,agency_role,invited_by,token_hash,expires_at)
    values (v_agency_id,v_email,v_invited_user_id,v_role,v_uid,v_token_hash,v_expires) returning id into v_id;
    perform agencies.record_agency_event(v_agency_id,'agency.member.invited','agency_invitation',v_id::text,jsonb_build_object('role',v_role,'delivery',case when v_token_hash is null then 'identity_bound' else 'token' end));
    return jsonb_build_object('id',v_id,'agency_id',v_agency_id,'status','pending','expires_at',v_expires,'delivery',case when v_token_hash is null then 'identity_bound' else 'token' end);
  end if;

  if p_action in ('resend_invitation','revoke_invitation') then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','invitationId','tokenHash']);
    v_id := agencies.payload_uuid(p_payload,'invitationId');
    if v_id is null then raise exception 'invalid_invitation_id'; end if;
    select agency_id,status into v_invitation_agency,v_invitation_status from agencies.agency_invitations where id=v_id for update;
    if not found then raise exception 'invitation_not_found'; end if;
    if v_agency_id is not null and v_agency_id <> v_invitation_agency then raise exception 'cross_agency_invitation'; end if;
    v_agency_id := v_invitation_agency;
    if not agencies.authorize_agency(v_agency_id,'agencies.members.manage','agency.members.manage') then raise exception 'not_authorized'; end if;
    if p_action = 'resend_invitation' then
      if v_invitation_status not in ('pending','expired') then raise exception 'invalid_invitation_transition'; end if;
      v_token_hash_hex := agencies.payload_text(p_payload,'tokenHash',64,false);
      if v_token_hash_hex is not null then
        if v_token_hash_hex !~ '^[0-9a-fA-F]{64}$' then raise exception 'invalid_invitation_token'; end if;
        v_token_hash := decode(v_token_hash_hex,'hex');
      end if;
      -- Refreshing an identity-bound invitation does not claim that email was
      -- sent. Token-based resend requires a fresh digest from the mail worker.
      update agencies.agency_invitations set status='pending',expires_at=now()+interval '7 days',revoked_at=null,
        token_hash=coalesce(v_token_hash,token_hash),updated_at=now() where id=v_id;
      perform agencies.record_agency_event(v_agency_id,'agency.invitation.refreshed','agency_invitation',v_id::text,jsonb_build_object('delivery','not_connected'));
      return jsonb_build_object('id',v_id,'status','pending','expires_at',now()+interval '7 days','delivery','not_connected');
    else
      if v_invitation_status not in ('pending','expired') then raise exception 'invalid_invitation_transition'; end if;
      update agencies.agency_invitations set status='revoked',revoked_at=now(),updated_at=now() where id=v_id;
      perform agencies.record_agency_event(v_agency_id,'agency.invitation.revoked','agency_invitation',v_id::text,'{}'::jsonb);
      return jsonb_build_object('id',v_id,'status','revoked');
    end if;
  end if;

  if p_action in ('change_member_role','remove_member','transfer_ownership') then
    v_member_id := agencies.payload_uuid(p_payload,'memberId');
    if p_action = 'transfer_ownership' then
      perform agencies.assert_payload_keys(p_payload,array['agencyId','id','newOwnerUserId']);
    else
      perform agencies.assert_payload_keys(p_payload,array['agencyId','id','memberId','role']);
      if v_member_id is null then raise exception 'invalid_member_id'; end if;
    end if;
    if not agencies.authorize_agency(v_agency_id,'agencies.members.manage','agency.members.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    perform 1 from agencies.agencies where id=v_agency_id for update;

    if p_action = 'transfer_ownership' then
      if not ((admin.has_permission('agencies.ownership.transfer') and admin.has_permission('agencies.members.manage'))
        or agencies.has_agency_permission(v_agency_id,'agency.ownership.transfer')) then raise exception 'not_authorized'; end if;
      v_owner_id := agencies.payload_uuid(p_payload,'newOwnerUserId');
      if v_owner_id is null then raise exception 'invalid_owner'; end if;
      if not exists (select 1 from agencies.agency_members where agency_id=v_agency_id and user_id=v_owner_id and membership_status='active' and agency_role<>'owner') then
        raise exception 'new_owner_must_be_active_member';
      end if;
      select count(*)::integer into v_owner_count from agencies.agency_members where agency_id=v_agency_id and agency_role='owner' and membership_status='active';
      if v_owner_count <> 1 then raise exception 'agency_requires_exactly_one_active_owner'; end if;
      update agencies.agency_members set agency_role='manager',updated_at=now()
      where agency_id=v_agency_id and agency_role='owner' and membership_status='active';
      update agencies.agency_members set agency_role='owner',membership_status='active',joined_at=coalesce(joined_at,now()),removed_at=null,removed_by=null,updated_at=now()
      where agency_id=v_agency_id and user_id=v_owner_id and membership_status='active';
      if not found then raise exception 'new_owner_must_be_active_member'; end if;
      select count(*)::integer into v_owner_count from agencies.agency_members where agency_id=v_agency_id and agency_role='owner' and membership_status='active';
      if v_owner_count <> 1 then raise exception 'agency_requires_exactly_one_active_owner'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.ownership.transferred','agency',v_agency_id::text,jsonb_build_object('new_owner_user_id',v_owner_id));
      return jsonb_build_object('id',v_agency_id,'new_owner_user_id',v_owner_id);
    end if;

    if not exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id) then raise exception 'agency_member_not_found'; end if;
    if p_action = 'change_member_role' then
      v_role := agencies.payload_text(p_payload,'role',80,true);
      if v_role = 'owner' then raise exception 'use_transfer_ownership'; end if;
      if not exists (select 1 from agencies.agency_roles where key=v_role) then raise exception 'invalid_agency_role'; end if;
      if exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id and agency_role='owner') then
        raise exception 'use_transfer_ownership';
      end if;
      update agencies.agency_members set agency_role=v_role,updated_at=now()
      where id=v_member_id and agency_id=v_agency_id and membership_status='active';
      if not found then raise exception 'invalid_member_transition'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.member.role_changed','agency_member',v_member_id::text,jsonb_build_object('role',v_role));
      return jsonb_build_object('id',v_member_id,'role',v_role);
    else
      if exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id and agency_role='owner') then
        raise exception 'use_transfer_ownership';
      end if;
      update agencies.agency_members set membership_status='removed',removed_at=now(),removed_by=v_uid,updated_at=now()
      where id=v_member_id and agency_id=v_agency_id and membership_status='active';
      if not found then raise exception 'invalid_member_transition'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.member.removed','agency_member',v_member_id::text,'{}'::jsonb);
      return jsonb_build_object('id',v_member_id,'status','removed');
    end if;
  end if;

  if p_action = 'update_settings' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','settings']);
    if not agencies.authorize_agency(v_agency_id,'agencies.settings.manage','agency.settings.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    v_settings := p_payload->'settings';
    if v_settings is null or jsonb_typeof(v_settings) <> 'object' or pg_column_size(v_settings) > 4096 then raise exception 'invalid_settings'; end if;
    if exists (select 1 from jsonb_object_keys(v_settings) k where not (k = any(array['default_currency','timezone','notifications_enabled','campaign_visibility']))) then
      raise exception 'invalid_settings';
    end if;
    for v_key in select jsonb_object_keys(v_settings) loop
      v_value := v_settings->v_key;
      if v_value = 'null'::jsonb then
        delete from agencies.agency_settings where agency_id=v_agency_id and key=v_key;
      else
        if v_key = 'default_currency' then
          if jsonb_typeof(v_value) <> 'string' or v_value #>> '{}' not in ('INR','USD','EUR','GBP','AUD','CAD','SGD') then raise exception 'invalid_settings'; end if;
        elsif v_key = 'timezone' then
          if jsonb_typeof(v_value) <> 'string' or v_value #>> '{}' not in ('UTC','Asia/Kolkata','Asia/Dubai','Europe/London','America/New_York','Australia/Sydney') then raise exception 'invalid_settings'; end if;
        elsif v_key = 'notifications_enabled' then
          if jsonb_typeof(v_value) <> 'boolean' then raise exception 'invalid_settings'; end if;
        elsif v_key = 'campaign_visibility' then
          if jsonb_typeof(v_value) <> 'string' or v_value #>> '{}' not in ('private','shared') then raise exception 'invalid_settings'; end if;
        else raise exception 'invalid_settings'; end if;
        insert into agencies.agency_settings (agency_id,key,value,updated_by,updated_at)
        values (v_agency_id,v_key,v_value,v_uid,now())
        on conflict (agency_id,key) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
      end if;
      v_updated_keys := v_updated_keys || jsonb_build_array(v_key);
    end loop;
    perform agencies.record_agency_event(v_agency_id,'agency.settings.updated','agency_settings',v_agency_id::text,jsonb_build_object('keys',v_updated_keys));
    return jsonb_build_object('id',v_agency_id,'updated_keys',v_updated_keys);
  end if;

  raise exception 'unsupported_action';
end $$;

revoke all on function agencies.assert_payload_keys(jsonb,text[]) from public,anon,authenticated,service_role;
revoke all on function admin.agency_mutate(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function admin.agency_mutate(text,jsonb) to authenticated;
notify pgrst, 'reload schema';


-- Production explicit agency relationship writes.
-- Source marketplace rows are referenced, never copied or automatically assigned.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_members') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('public.brands') is null or to_regclass('public.creators') is null or to_regclass('public.campaigns') is null then
    raise exception 'production_marketplace_schema_required';
  end if;
end $$;

create or replace function admin.agency_relationship_mutate(p_kind text, p_operation text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_agency_id uuid;
  v_relationship_agency uuid;
  v_relationship_id uuid;
  v_target_id uuid;
  v_member_id uuid;
  v_member_text text;
  v_status text;
  v_new_status text;
  v_current_status text;
  v_exclusive boolean;
  v_performance boolean;
  v_start_date date;
  v_end_date date;
  v_manager uuid;
  v_reference text;
  v_commission_text text;
  v_commission numeric(5,2);
  v_responsibilities text;
  v_reason text;
  v_member_ids jsonb;
  v_count integer := 0;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  if p_kind not in ('brand','creator','campaign') or p_operation not in ('create','update','approve','reject','end','remove','assign_team','remove_team') then
    raise exception 'unsupported_relationship_action';
  end if;
  if p_operation in ('assign_team','remove_team') and p_kind <> 'campaign' then raise exception 'unsupported_relationship_action'; end if;
  if p_operation in ('approve','reject') and p_kind <> 'creator' then raise exception 'unsupported_relationship_action'; end if;
  if p_operation = 'remove' and p_kind <> 'campaign' then raise exception 'unsupported_relationship_action'; end if;

  if p_operation = 'create' then
    if p_kind = 'brand' then
      perform agencies.assert_payload_keys(p_payload,array['agencyId','targetId','exclusive','startDate','endDate','accountManagerId','relationshipReference']);
    elsif p_kind = 'creator' then
      perform agencies.assert_payload_keys(p_payload,array['agencyId','targetId','exclusive','startDate','endDate','commissionRate','accountManagerId']);
    else
      perform agencies.assert_payload_keys(p_payload,array['agencyId','targetId','responsibilities','performanceVisibility']);
    end if;
    v_agency_id := agencies.payload_uuid(p_payload,'agencyId');
    v_target_id := agencies.payload_uuid(p_payload,'targetId');
    if v_agency_id is null or v_target_id is null then raise exception 'invalid_relationship_target'; end if;
    if not agencies.authorize_agency(v_agency_id,'agencies.relationships.manage','agency.relationships.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    if p_kind = 'brand' and not exists (select 1 from public.brands where id=v_target_id) then raise exception 'brand_not_found'; end if;
    if p_kind = 'creator' and not exists (select 1 from public.creators where id=v_target_id) then raise exception 'creator_not_found'; end if;
    if p_kind = 'campaign' and not exists (select 1 from public.campaigns where id=v_target_id) then raise exception 'campaign_not_found'; end if;

    v_exclusive := coalesce(agencies.payload_boolean(p_payload,'exclusive'),false);
    v_performance := coalesce(agencies.payload_boolean(p_payload,'performanceVisibility'),false);
    v_manager := agencies.payload_uuid(p_payload,'accountManagerId');
    v_reference := agencies.payload_text(p_payload,'relationshipReference',200,false);
    v_responsibilities := agencies.payload_text(p_payload,'responsibilities',2000,false);
    v_start_date := null; v_end_date := null;
    if nullif(p_payload->>'startDate','') is not null then
      begin v_start_date := (p_payload->>'startDate')::date;
      exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
    end if;
    if nullif(p_payload->>'endDate','') is not null then
      begin v_end_date := (p_payload->>'endDate')::date;
      exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
    end if;
    if v_start_date is not null and v_end_date is not null and v_end_date < v_start_date then raise exception 'invalid_relationship_date'; end if;
    v_commission_text := agencies.payload_text(p_payload,'commissionRate',10,false);
    if v_commission_text is not null then
      if v_commission_text !~ '^[0-9]+(?:\.[0-9]{1,2})?$' then raise exception 'invalid_commission_rate'; end if;
      v_commission := v_commission_text::numeric;
      if v_commission < 0 or v_commission > 100 then raise exception 'invalid_commission_rate'; end if;
    end if;

    if p_kind = 'brand' then
      insert into agencies.agency_brand_relationships (agency_id,brand_id,status,exclusive,start_date,end_date,assigned_account_manager,relationship_reference,created_by)
      values (v_agency_id,v_target_id,'pending',v_exclusive,v_start_date,v_end_date,v_manager,v_reference,v_uid) returning id into v_relationship_id;
    elsif p_kind = 'creator' then
      insert into agencies.agency_creator_relationships (agency_id,creator_id,status,exclusive,contract_start_date,contract_end_date,commission_rate,assigned_account_manager,requested_by)
      values (v_agency_id,v_target_id,'requested',v_exclusive,v_start_date,v_end_date,v_commission,v_manager,v_uid) returning id into v_relationship_id;
    else
      insert into agencies.agency_campaign_relationships (agency_id,campaign_id,status,responsibilities,performance_visibility,assigned_by)
      values (v_agency_id,v_target_id,'assigned',v_responsibilities,v_performance,v_uid) returning id into v_relationship_id;
    end if;
    perform agencies.record_agency_event(v_agency_id,'agency.'||p_kind||'.relationship.requested','agency_'||p_kind||'_relationship',v_relationship_id::text,jsonb_build_object('target_id',v_target_id));
    return jsonb_build_object('id',v_relationship_id,'agency_id',v_agency_id,'status',case p_kind when 'brand' then 'pending' when 'creator' then 'requested' else 'assigned' end);
  end if;

  v_relationship_id := agencies.payload_uuid(p_payload,'relationshipId');
  if v_relationship_id is null then raise exception 'invalid_relationship_id'; end if;
  if p_operation in ('assign_team','remove_team') then
    perform agencies.assert_payload_keys(p_payload,case when p_operation='assign_team'
      then array['relationshipId','agencyId','memberIds','responsibilities','performanceVisibility']
      else array['relationshipId','agencyId','memberId'] end);
  elsif p_operation in ('approve','reject') then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','reason']);
  elsif p_operation in ('end','remove') then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId']);
  elsif p_kind = 'brand' then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','status','exclusive','startDate','endDate','accountManagerId','relationshipReference']);
  elsif p_kind = 'creator' then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','status','exclusive','startDate','endDate','commissionRate','accountManagerId']);
  else
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','status','responsibilities','performanceVisibility']);
  end if;

  if p_kind = 'brand' then
    select agency_id,status into v_relationship_agency,v_current_status from agencies.agency_brand_relationships where id=v_relationship_id for update;
  elsif p_kind = 'creator' then
    select agency_id,status into v_relationship_agency,v_current_status from agencies.agency_creator_relationships where id=v_relationship_id for update;
  else
    select agency_id,status into v_relationship_agency,v_current_status from agencies.agency_campaign_relationships where id=v_relationship_id for update;
  end if;
  if not found then raise exception 'relationship_not_found'; end if;
  v_agency_id := agencies.payload_uuid(p_payload,'agencyId');
  if v_agency_id is not null and v_agency_id <> v_relationship_agency then raise exception 'cross_agency_relationship'; end if;
  v_agency_id := v_relationship_agency;
  if not agencies.authorize_agency(v_agency_id,'agencies.relationships.manage','agency.relationships.manage') then raise exception 'not_authorized'; end if;
  perform agencies.assert_agency_active(v_agency_id);
  if v_current_status in ('ended','removed','rejected','completed') then raise exception 'invalid_relationship_transition'; end if;

  if p_operation in ('assign_team','remove_team') then
    if p_operation = 'remove_team' then
      v_member_id := agencies.payload_uuid(p_payload,'memberId');
      if v_member_id is null then raise exception 'invalid_member_id'; end if;
      delete from agencies.agency_campaign_team_members where relationship_id=v_relationship_id and agency_id=v_agency_id and member_id=v_member_id;
      if not found then raise exception 'campaign_team_member_not_found'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.campaign.team_member_removed','agency_campaign_relationship',v_relationship_id::text,jsonb_build_object('member_id',v_member_id));
      return jsonb_build_object('id',v_relationship_id,'member_id',v_member_id,'removed',true);
    end if;
    v_member_ids := p_payload->'memberIds';
    if v_member_ids is null or jsonb_typeof(v_member_ids) <> 'array' or jsonb_array_length(v_member_ids) < 1 or jsonb_array_length(v_member_ids) > 100 then
      raise exception 'invalid_campaign_team';
    end if;
    v_performance := coalesce(agencies.payload_boolean(p_payload,'performanceVisibility'),false);
    v_responsibilities := agencies.payload_text(p_payload,'responsibilities',2000,false);
    for v_member_text in select value from jsonb_array_elements_text(v_member_ids) loop
      begin v_member_id := v_member_text::uuid;
      exception when invalid_text_representation then raise exception 'invalid_member_id'; end;
      if not exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id and membership_status='active') then
        raise exception 'cross_agency_campaign_assignment';
      end if;
      insert into agencies.agency_campaign_team_members (relationship_id,agency_id,member_id,responsibilities,performance_visibility)
      values (v_relationship_id,v_agency_id,v_member_id,v_responsibilities,v_performance)
      on conflict (relationship_id,member_id) do update set responsibilities=excluded.responsibilities,performance_visibility=excluded.performance_visibility;
      v_count := v_count + 1;
    end loop;
    perform agencies.record_agency_event(v_agency_id,'agency.campaign.team_assigned','agency_campaign_relationship',v_relationship_id::text,jsonb_build_object('assigned_count',v_count));
    return jsonb_build_object('id',v_relationship_id,'assigned_count',v_count);
  end if;

  v_exclusive := agencies.payload_boolean(p_payload,'exclusive');
  v_performance := agencies.payload_boolean(p_payload,'performanceVisibility');
  v_manager := agencies.payload_uuid(p_payload,'accountManagerId');
  v_reference := agencies.payload_text(p_payload,'relationshipReference',200,false);
  v_responsibilities := agencies.payload_text(p_payload,'responsibilities',2000,false);
  v_reason := agencies.payload_text(p_payload,'reason',2000,false);
  v_start_date := null; v_end_date := null;
  if nullif(p_payload->>'startDate','') is not null then
    begin v_start_date := (p_payload->>'startDate')::date;
    exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
  end if;
  if nullif(p_payload->>'endDate','') is not null then
    begin v_end_date := (p_payload->>'endDate')::date;
    exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
  end if;
  if v_start_date is not null and v_end_date is not null and v_end_date < v_start_date then raise exception 'invalid_relationship_date'; end if;
  v_commission_text := agencies.payload_text(p_payload,'commissionRate',10,false);
  if v_commission_text is not null then
    if v_commission_text !~ '^[0-9]+(?:\.[0-9]{1,2})?$' then raise exception 'invalid_commission_rate'; end if;
    v_commission := v_commission_text::numeric;
    if v_commission < 0 or v_commission > 100 then raise exception 'invalid_commission_rate'; end if;
  end if;

  if p_operation = 'approve' then
    if v_current_status not in ('requested','pending') then raise exception 'invalid_relationship_transition'; end if;
    v_new_status := 'approved';
  elsif p_operation = 'reject' then
    if v_current_status not in ('requested','pending') then raise exception 'invalid_relationship_transition'; end if;
    if v_reason is null or v_reason = '' then raise exception 'reason_required'; end if;
    v_new_status := 'rejected';
  elsif p_operation = 'end' then
    v_new_status := case p_kind when 'campaign' then 'completed' else 'ended' end;
  elsif p_operation = 'remove' then
    v_new_status := 'removed';
  else
    v_new_status := coalesce(agencies.payload_text(p_payload,'status',30,false),v_current_status);
  end if;

  if p_kind = 'brand' and v_new_status not in ('pending','active','paused','ended') then raise exception 'invalid_relationship_status'; end if;
  if p_kind = 'creator' and v_new_status not in ('requested','pending','approved','active','rejected','ended') then raise exception 'invalid_relationship_status'; end if;
  if p_kind = 'campaign' and v_new_status not in ('assigned','active','paused','completed','removed') then raise exception 'invalid_relationship_status'; end if;
  if p_operation = 'update' and p_kind = 'creator' and v_new_status <> v_current_status
     and not (v_current_status = 'approved' and v_new_status = 'active') then
    raise exception 'invalid_relationship_transition';
  end if;

  if p_kind = 'brand' then
    update agencies.agency_brand_relationships set
      status=v_new_status,
      exclusive=case when p_payload ? 'exclusive' then v_exclusive else exclusive end,
      start_date=case when p_payload ? 'startDate' then v_start_date else start_date end,
      end_date=case when p_payload ? 'endDate' then v_end_date else end_date end,
      assigned_account_manager=case when p_payload ? 'accountManagerId' then v_manager else assigned_account_manager end,
      relationship_reference=case when p_payload ? 'relationshipReference' then v_reference else relationship_reference end,
      ended_at=case when v_new_status='ended' then now() else ended_at end
    where id=v_relationship_id;
  elsif p_kind = 'creator' then
    update agencies.agency_creator_relationships set
      status=v_new_status,
      exclusive=case when p_payload ? 'exclusive' then v_exclusive else exclusive end,
      contract_start_date=case when p_payload ? 'startDate' then v_start_date else contract_start_date end,
      contract_end_date=case when p_payload ? 'endDate' then v_end_date else contract_end_date end,
      commission_rate=case when p_payload ? 'commissionRate' then v_commission else commission_rate end,
      assigned_account_manager=case when p_payload ? 'accountManagerId' then v_manager else assigned_account_manager end,
      reviewed_by=case when p_operation in ('approve','reject') then v_uid else reviewed_by end,
      reviewed_at=case when p_operation in ('approve','reject') then now() else reviewed_at end,
      ended_at=case when v_new_status='ended' then now() else ended_at end
    where id=v_relationship_id;
  else
    update agencies.agency_campaign_relationships set
      status=v_new_status,
      responsibilities=case when p_payload ? 'responsibilities' then v_responsibilities else responsibilities end,
      performance_visibility=case when p_payload ? 'performanceVisibility' then v_performance else performance_visibility end,
      started_at=case when v_new_status='active' and started_at is null then now() else started_at end,
      ended_at=case when v_new_status in ('completed','removed') then now() else ended_at end
    where id=v_relationship_id;
  end if;
  perform agencies.record_agency_event(v_agency_id,'agency.'||p_kind||'.relationship.'||p_operation,'agency_'||p_kind||'_relationship',v_relationship_id::text,jsonb_build_object('status',v_new_status,'reason',v_reason));
  return jsonb_build_object('id',v_relationship_id,'agency_id',v_agency_id,'status',v_new_status);
end $$;

revoke all on function admin.agency_relationship_mutate(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function admin.agency_relationship_mutate(text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';


-- Production invitation acceptance and private document registration.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_members') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('public.brands') is null or to_regclass('public.creators') is null or to_regclass('public.campaigns') is null then
    raise exception 'production_marketplace_schema_required';
  end if;
end $$;

create or replace function admin.agency_accept_invitation(p_invitation_id uuid, p_token_hash bytea default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_auth_email text;
  v_email_confirmed boolean;
  v_invited_user uuid;
  v_invited_by uuid;
  v_agency uuid;
  v_role text;
  v_status text;
  v_expires timestamptz;
  v_hash bytea;
  v_member_id uuid;
  v_member_status text;
  v_already_member boolean := false;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_invitation_id is null then raise exception 'invalid_invitation_id'; end if;
  if not agencies.has_secure_session() then raise exception 'invitation_requires_aal2_mfa'; end if;

  select agency_id,email,invited_user_id,invited_by,agency_role,status,expires_at,token_hash
    into v_agency,v_email,v_invited_user,v_invited_by,v_role,v_status,v_expires,v_hash
    from agencies.agency_invitations where id=p_invitation_id for update;
  if not found then raise exception 'invitation_not_found'; end if;
  if v_status not in ('pending','expired') then raise exception 'invalid_invitation_transition'; end if;
  if v_expires is not null and v_expires <= now() then
    update agencies.agency_invitations set status='expired',updated_at=now() where id=p_invitation_id;
    raise exception 'invitation_expired';
  end if;
  if not exists (select 1 from agencies.agencies where id=v_agency and account_status='active') then
    if exists (select 1 from agencies.agencies where id=v_agency) then raise exception 'agency_suspended'; end if;
    raise exception 'agency_not_found';
  end if;
  if v_invited_user is not null and v_invited_user <> v_uid then raise exception 'invitation_user_mismatch'; end if;

  select lower(email),email_confirmed_at is not null into v_auth_email,v_email_confirmed from auth.users where id=v_uid;
  if not found or not v_email_confirmed or v_auth_email <> v_email then raise exception 'invitation_email_mismatch'; end if;

  -- p_token_hash is a SHA-256 digest computed by the server-side mail worker;
  -- neither this function nor its response accepts or returns a raw token.
  if v_hash is not null then
    if p_token_hash is null or length(p_token_hash) <> 32 or p_token_hash <> v_hash then
      raise exception 'invitation_token_invalid';
    end if;
  elsif p_token_hash is not null then
    raise exception 'invitation_token_not_supported_for_identity_bound_invite';
  end if;

  select id,membership_status into v_member_id,v_member_status
    from agencies.agency_members where agency_id=v_agency and user_id=v_uid;
  if found and v_member_status = 'active' then
    v_already_member := true;
  elsif found and v_member_status = 'suspended' then
    raise exception 'membership_suspended';
  elsif found then
    update agencies.agency_members set
      agency_role=v_role,membership_status='active',joined_at=now(),removed_at=null,removed_by=null,updated_at=now()
    where id=v_member_id and agency_id=v_agency returning id into v_member_id;
  else
    insert into agencies.agency_members (agency_id,user_id,agency_role,membership_status,invited_by,joined_at)
    values (v_agency,v_uid,v_role,'active',v_invited_by,now()) returning id into v_member_id;
  end if;
  if v_member_id is null then raise exception 'agency_member_not_found'; end if;

  update agencies.agency_invitations set
    status='accepted',accepted_at=now(),accepted_auth_user_id=v_uid,updated_at=now()
  where id=p_invitation_id;
  if not v_already_member then
    perform agencies.record_agency_event(v_agency,'agency.member.invitation_accepted','agency_member',v_member_id::text,'{}'::jsonb);
  end if;
  return jsonb_build_object('agency_id',v_agency,'membership_id',v_member_id,'membership_status','active','already_member',v_already_member);
end $$;

create or replace function admin.agency_register_document(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_agency uuid;
  v_type text;
  v_path text;
  v_prefix text;
  v_filename text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  perform agencies.assert_payload_keys(p_payload,array['agencyId','documentType','objectPath']);
  v_agency := agencies.payload_uuid(p_payload,'agencyId');
  v_type := agencies.payload_text(p_payload,'documentType',80,true);
  v_path := agencies.payload_text(p_payload,'objectPath',1000,true);
  if v_agency is null then raise exception 'invalid_agency_id'; end if;
  if v_type not in ('registration','gst','pan','trade_license','tax_certificate','identity','ownership_proof','other') then raise exception 'invalid_document_type'; end if;
  if not agencies.authorize_agency(v_agency,'agencies.documents.manage','agency.documents.write') then raise exception 'not_authorized'; end if;
  perform agencies.assert_agency_active(v_agency);

  v_prefix := v_agency::text || '/';
  v_filename := substring(v_path from char_length(v_prefix) + 1);
  if not starts_with(v_path,v_prefix) or v_filename is null or v_filename = ''
     or v_filename like '%/%' or v_filename like '%..%'
     or v_filename !~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' then
    raise exception 'invalid_document_path';
  end if;
  if not exists (select 1 from storage.buckets where id='agency-verification' and public=false) then
    raise exception 'agency_verification_bucket_must_be_private';
  end if;
  -- The object must already exist and belong to the authenticated uploader.
  -- A caller cannot register another agency's object by guessing its key.
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id='agency-verification' and o.name=v_path
      and (o.owner=v_uid or o.owner_id=v_uid::text)
  ) then raise exception 'document_object_not_owned'; end if;

  insert into agencies.agency_documents (agency_id,document_type,object_path,uploaded_by)
  values (v_agency,v_type,v_path,v_uid) returning id into v_id;
  perform agencies.record_agency_event(v_agency,'agency.document.registered','agency_document',v_id::text,'{}'::jsonb);
  return jsonb_build_object('id',v_id,'agency_id',v_agency,'document_type',v_type);
end $$;

revoke all on function admin.agency_accept_invitation(uuid,bytea),admin.agency_register_document(jsonb) from public,anon,authenticated,service_role;
grant execute on function admin.agency_accept_invitation(uuid,bytea),admin.agency_register_document(jsonb) to authenticated;
notify pgrst, 'reload schema';



-- Storage remains private. Object paths are exactly <agency UUID>/<filename>.
-- The helper exposes only a boolean authorization decision; it does not expose
-- agency rows or document metadata. AAL2, current Auth session and agency
-- membership or explicit platform document permission are rechecked for every file operation.
create or replace function public.production_admin_agency_storage_allowed(
  p_object_name text,
  p_permission text
) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare
  v_folder text;
  v_agency_id uuid;
begin
  if auth.uid() is null or p_permission not in ('agency.documents.read','agency.documents.write','agency.documents.cleanup') then
    return false;
  end if;
  if p_object_name is null
     or p_object_name !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]*$'
     or p_object_name ~ '\.\.' then
    return false;
  end if;
  v_folder := (storage.foldername(p_object_name))[1];
  begin
    v_agency_id := v_folder::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return agencies.has_secure_session()
    and (
      (p_permission='agency.documents.read' and (
        agencies.has_agency_permission(v_agency_id,'agency.documents.read')
        or admin.has_permission('agencies.documents.read')
      ))
      or (p_permission in ('agency.documents.write','agency.documents.cleanup') and (
        agencies.has_agency_permission(v_agency_id,'agency.documents.write')
        or admin.has_permission('agencies.documents.manage')
      ))
    )
    and (p_permission <> 'agency.documents.cleanup' or not exists (
      select 1 from agencies.agency_documents d where d.object_path=p_object_name
    ))
    and exists (
      select 1 from agencies.agencies a
      where a.id=v_agency_id and a.account_status='active'
    );
end $$;
revoke all on function public.production_admin_agency_storage_allowed(text,text) from public,anon,authenticated,service_role;
grant execute on function public.production_admin_agency_storage_allowed(text,text) to authenticated;

create policy agency_verification_objects_upload
on storage.objects for insert to authenticated
with check (
  bucket_id='agency-verification'
  and public.production_admin_agency_storage_allowed(name,'agency.documents.write')
);
create policy agency_verification_objects_read
on storage.objects for select to authenticated
using (
  bucket_id='agency-verification'
  and public.production_admin_agency_storage_allowed(name,'agency.documents.read')
);

-- A just-uploaded object may be cleaned up if metadata registration fails.
-- Only its uploader can delete it, and registered evidence cannot be removed.
create policy agency_verification_objects_delete
on storage.objects for delete to authenticated
using (
  bucket_id='agency-verification'
  and public.production_admin_agency_storage_allowed(name,'agency.documents.cleanup')
  and (owner=auth.uid() or owner_id=auth.uid()::text)
);



-- Production PostgREST exposes public, not admin. These narrow wrappers are
-- the only Agency Management RPCs exposed to authenticated browser sessions.
-- The underlying SECURITY DEFINER functions repeat the exact AAL2, TOTP,
-- session, platform-role or tenant-membership checks for each operation.
create or replace function public.production_admin_agency_session_authorized()
returns boolean
language sql stable security definer set search_path=''
as $$ select auth.uid() is not null and admin.agency_session_authorized() $$;

create or replace function public.production_admin_agency_directory(p_filters jsonb default '{}'::jsonb)
returns jsonb
language sql stable security definer set search_path=''
as $$ select admin.agency_directory(p_filters) $$;

create or replace function public.production_admin_agency_details(p_agency_id uuid)
returns jsonb
language sql stable security definer set search_path=''
as $$ select admin.agency_details(p_agency_id) $$;

create or replace function public.production_admin_agency_mutate(p_action text,p_payload jsonb)
returns jsonb
language sql security definer set search_path=''
as $$ select admin.agency_mutate(p_action,p_payload) $$;

create or replace function public.production_admin_agency_relationship_mutate(p_kind text,p_operation text,p_payload jsonb)
returns jsonb
language sql security definer set search_path=''
as $$ select admin.agency_relationship_mutate(p_kind,p_operation,p_payload) $$;

create or replace function public.production_admin_agency_accept_invitation(p_invitation_id uuid,p_token_hash bytea default null)
returns jsonb
language sql security definer set search_path=''
as $$ select admin.agency_accept_invitation(p_invitation_id,p_token_hash) $$;

create or replace function public.production_admin_agency_register_document(p_payload jsonb)
returns jsonb
language sql security definer set search_path=''
as $$ select admin.agency_register_document(p_payload) $$;

revoke all on function public.production_admin_agency_session_authorized(),
  public.production_admin_agency_directory(jsonb),
  public.production_admin_agency_details(uuid),
  public.production_admin_agency_mutate(text,jsonb),
  public.production_admin_agency_relationship_mutate(text,text,jsonb),
  public.production_admin_agency_accept_invitation(uuid,bytea),
  public.production_admin_agency_register_document(jsonb)
from public,anon,authenticated,service_role;

grant execute on function public.production_admin_agency_session_authorized(),
  public.production_admin_agency_directory(jsonb),
  public.production_admin_agency_details(uuid),
  public.production_admin_agency_mutate(text,jsonb),
  public.production_admin_agency_relationship_mutate(text,text,jsonb),
  public.production_admin_agency_accept_invitation(uuid,bytea),
  public.production_admin_agency_register_document(jsonb)
to authenticated;

notify pgrst, 'reload schema';

