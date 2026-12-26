create table public.crm_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision >= 1),
  payload jsonb not null check (jsonb_typeof(payload)='object' and payload @> '{"version":1}'),
  updated_at timestamptz not null default now()
);
alter table public.crm_state enable row level security;
revoke all on table public.crm_state from public, anon, authenticated;
grant select, insert, update on public.crm_state to authenticated;
create policy crm_read on public.crm_state for select to authenticated using ((select auth.uid())=user_id);
create policy crm_create on public.crm_state for insert to authenticated with check ((select auth.uid())=user_id);
create policy crm_write on public.crm_state for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
