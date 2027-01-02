create policy yaarlink_app_all on public.rate_limit_buckets
  for all to yaarlink_app using (true) with check (true);

create policy yaarlink_app_all on public.auth_failure_lockouts
  for all to yaarlink_app using (true) with check (true);
