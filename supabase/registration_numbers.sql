-- Display only. The UUID remains the owner key throughout ATLANT.
set local lock_timeout = '4s';
create schema if not exists atlant_private;
create table atlant_private.registration_counter (
  singleton boolean primary key default true check(singleton),
  last_number bigint not null
);
revoke all on atlant_private.registration_counter from public, anon, authenticated;

create table public.atlant_numbers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  number bigint unique not null check(number>0)
);
alter table public.atlant_numbers enable row level security;
revoke all on public.atlant_numbers from public, anon, authenticated;
grant select on public.atlant_numbers to authenticated;
create policy read_own_number on public.atlant_numbers for select to authenticated
  using ((select auth.uid())=user_id);

create function atlant_private.assign_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare assigned bigint;
begin
  update atlant_private.registration_counter set last_number=last_number+1
    where singleton returning last_number into strict assigned;
  insert into public.atlant_numbers(user_id,number) values (new.id,assigned);
  return new;
end;
$$;
revoke all on function atlant_private.assign_number() from public, anon, authenticated;

-- Trigger installation serializes the backfill with new registrations.
create trigger atlant_registration_number after insert on auth.users
  for each row execute function atlant_private.assign_number();
insert into public.atlant_numbers(user_id,number)
  select id,row_number() over(order by created_at,id) from auth.users;
insert into atlant_private.registration_counter(last_number)
  select count(*) from public.atlant_numbers;
notify pgrst, 'reload schema';