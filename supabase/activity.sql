create table public.atlant_activity_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  primary key(user_id,day)
);
alter table public.atlant_activity_days enable row level security;
revoke all on public.atlant_activity_days from public, anon, authenticated;
grant select,insert on public.atlant_activity_days to authenticated;
create policy activity_read on public.atlant_activity_days for select to authenticated
  using ((select auth.uid())=user_id);
create policy activity_add on public.atlant_activity_days for insert to authenticated
  with check ((select auth.uid())=user_id and day<=current_date+1);
