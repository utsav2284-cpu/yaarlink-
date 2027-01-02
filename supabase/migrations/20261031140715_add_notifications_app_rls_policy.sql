drop policy if exists yaarlink_app_all on public.notifications;

create policy yaarlink_app_all
  on public.notifications
  for all
  to yaarlink_app
  using (true)
  with check (true);
