-- Supabase Auth sessions may have no per-session absolute expiry.
-- A NULL not_after means no hard expiry was configured for that session; it
-- does not mean the session is missing or expired. Supabase still enforces
-- token validity, sign-out, time-box and inactivity policies independently.
-- Keep all identity, AAL2 and verified-TOTP checks unchanged.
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
        and (s.not_after is null or s.not_after > now())
    );
$$;
