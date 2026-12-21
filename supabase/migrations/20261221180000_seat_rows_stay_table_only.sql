-- The 50 demo admin seats stay table rows. They are not sign-in accounts.
-- abc_student is the one real abc-tutoring student login.
-- Seat 1 uses the same two-digit username pattern as the other seats.

update public.tutoring_seats
set username = 'abc_p6_01',
    updated_at = pg_catalog.now()
where center_slug = 'abc-tutoring'
  and seat_no = 1
  and username = 'abc_p6_001';

update public.tutoring_seats
set user_id = null,
    password_set = false,
    updated_at = pg_catalog.now()
where user_id is not null;

create or replace function public.is_center_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and username = 'abc_student'
  );
$$;

revoke all on function public.is_center_student() from public, anon;
grant execute on function public.is_center_student() to authenticated;

create or replace function public.change_username(new_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean text := lower(pg_catalog.btrim(coalesce(new_username, '')));
begin
  if uid is null then
    raise exception 'sign in required';
  end if;
  if clean !~ '^[a-z][a-z0-9_]{2,19}$' then
    raise exception 'invalid username';
  end if;
  if clean in ('abc_tutoring', 'abc-tutoring', 'abc_student') or clean ~ '^abc_p6_[0-9]{2}$' then
    raise exception 'username taken';
  end if;
  if exists (
    select 1 from public.tutoring_seats
    where username = clean
  ) then
    raise exception 'username taken';
  end if;
  if exists (
    select 1 from public.profiles
    where id = uid
      and username in ('abc_tutoring', 'abc-tutoring', 'abc_student')
  ) then
    raise exception 'username taken';
  end if;
  if exists (
    select 1 from public.profiles
    where username = clean
      and id <> uid
  ) then
    raise exception 'username taken';
  end if;
  perform pg_catalog.set_config('revision.allow_username_change', 'on', true);
  update public.profiles
  set username = clean
  where id = uid;
  update auth.users
  set
    email = clean || '@learners.localhost',
    raw_user_meta_data = pg_catalog.jsonb_set(
      coalesce(raw_user_meta_data, '{}'::jsonb),
      '{username}',
      pg_catalog.to_jsonb(clean),
      true
    )
  where id = uid;
  return clean;
end;
$$;

revoke all on function public.change_username(text) from public, anon, authenticated;
grant execute on function public.change_username(text) to authenticated;
