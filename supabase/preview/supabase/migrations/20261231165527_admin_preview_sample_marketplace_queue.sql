-- Read-only Preview queue for synthetic marketplace fixtures.
-- This is deliberately separate from admin.marketplace_review_queue, which
-- continues to read only the real public marketplace tables.

create or replace function admin.preview_sample_marketplace_queue(p_kind text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  result jsonb;
begin
  if p_kind is null or p_kind not in ('creator','campaign') then
    raise exception 'invalid_kind';
  end if;

  if not admin.has_permission(case when p_kind='creator' then 'creators.review' else 'campaigns.review' end) then
    raise exception 'not_authorized';
  end if;

  if p_kind='creator' then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', q.id,
          'display_name', q.display_name,
          'status', q.status,
          'original_status', q.original_status,
          'verification_status', q.verification_status,
          'platform', q.platform,
          'category', q.category,
          'followers', q.followers,
          'location', q.location,
          'instagram', q.instagram,
          'youtube', q.youtube,
          'profile_url', q.profile_url,
          'bio', q.bio,
          'created_at', q.created_at
        ) order by q.created_at desc
      ),
      '[]'::jsonb
    )
    into result
    from (
      select
        c.id,
        c.display_name,
        case c.status
          when 'pending_review' then 'pending'
          when 'active' then 'approved'
          when 'changes_requested' then 'incomplete'
          else c.status
        end as status,
        c.status as original_status,
        c.verification_status,
        case
          when c.instagram_url is not null and c.youtube_url is not null then 'Instagram and YouTube'
          when c.instagram_url is not null then 'Instagram'
          when c.youtube_url is not null then 'YouTube'
          else 'Social'
        end as platform,
        c.niche as category,
        c.follower_band as followers,
        null::text as location,
        c.instagram_url as instagram,
        c.youtube_url as youtube,
        coalesce(c.instagram_url, c.youtube_url) as profile_url,
        c.bio,
        c.created_at
      from preview.preview_creators c
      where c.is_synthetic is true
      order by c.created_at desc
      limit 200
    ) q;
  else
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', q.id,
          'title', q.title,
          'business_name', q.business_name,
          'status', q.status,
          'original_status', q.original_status,
          'verification_status', q.verification_status,
          'description', q.description,
          'budget', q.budget,
          'category', q.category,
          'location', q.location,
          'format', q.format,
          'expires_at', q.expires_at,
          'starts_on', q.starts_on,
          'website', q.website,
          'target_audience', q.target_audience,
          'creator_requirements', q.creator_requirements,
          'terms', q.terms,
          'created_at', q.created_at
        ) order by q.created_at desc
      ),
      '[]'::jsonb
    )
    into result
    from (
      select
        c.id,
        c.title,
        null::text as business_name,
        case c.status
          when 'pending_review' then 'pending'
          when 'live' then 'open'
          when 'ended' then 'closed'
          when 'completed' then 'closed'
          else c.status
        end as status,
        c.status as original_status,
        null::text as verification_status,
        c.description,
        c.budget_band as budget,
        null::text as category,
        null::text as location,
        c.deliverables as format,
        c.ends_on::timestamptz as expires_at,
        c.starts_on,
        null::text as website,
        c.target_audience,
        c.creator_requirements,
        c.terms,
        c.created_at
      from preview.preview_campaigns c
      where c.is_synthetic is true
      order by c.created_at desc
      limit 200
    ) q;
  end if;

  return result;
end;
$$;

create or replace function admin.guard_marketplace_review_target(
  p_kind text,
  p_id uuid,
  p_action text
)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
  if p_kind is null or p_kind not in ('creator','campaign')
     or p_id is null
     or p_action is null or p_action not in ('approve','reject') then
    raise exception 'invalid_action';
  end if;

  if not admin.has_permission(
    case
      when p_kind='creator' and p_action='approve' then 'creators.approve'
      when p_kind='creator' then 'creators.review'
      when p_action='approve' then 'campaigns.publish'
      else 'campaigns.review'
    end
  ) then
    raise exception 'not_authorized';
  end if;

  if p_kind='creator' and exists (
    select 1 from preview.preview_creators c
    where c.id=p_id and c.is_synthetic is true
  ) then
    raise exception 'preview_sample_read_only';
  end if;

  if p_kind='campaign' and exists (
    select 1 from preview.preview_campaigns c
    where c.id=p_id and c.is_synthetic is true
  ) then
    raise exception 'preview_sample_read_only';
  end if;
end;
$$;

revoke all on function admin.preview_sample_marketplace_queue(text) from public, anon, authenticated, service_role;
revoke all on function admin.guard_marketplace_review_target(text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function admin.preview_sample_marketplace_queue(text) to authenticated;
grant execute on function admin.guard_marketplace_review_target(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
