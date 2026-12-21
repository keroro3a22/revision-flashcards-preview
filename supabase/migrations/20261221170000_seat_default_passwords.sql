-- Seat rows can sign in with the password shown to the teacher.
-- A student who changes that password hides it from the teacher.
-- Reset password writes a new teacher-visible password.

alter table public.tutoring_seats
  add column if not exists password_visible boolean not null default true;

comment on column public.tutoring_seats.password is
  'Teacher-visible seat password. Empty after the student chooses their own password.';

comment on column public.tutoring_seats.password_visible is
  'True while the teacher can still see the seat password.';

update public.tutoring_seats
set password = 'abc-student',
    password_visible = true,
    password_set = true,
    updated_at = pg_catalog.now()
where coalesce(password, '') = ''
  and coalesce(password_visible, true) = true;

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
  ) or exists (
    select 1
    from public.tutoring_seats
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_center_student() from public, anon;
grant execute on function public.is_center_student() to authenticated;

create or replace function public.save_own_seat_password(new_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean text := coalesce(new_password, '');
begin
  if uid is null then
    raise exception 'sign in required';
  end if;
  if char_length(clean) < 6 or char_length(clean) > 72 then
    raise exception 'invalid password';
  end if;
  update public.tutoring_seats
  set password = '',
      password_visible = false,
      password_set = true,
      updated_at = pg_catalog.now()
  where user_id = uid;
  return found;
end;
$$;

revoke all on function public.save_own_seat_password(text) from public, anon;
grant execute on function public.save_own_seat_password(text) to authenticated;

create or replace function public.admin_rename_seat_user(p_user_id uuid, p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := lower(pg_catalog.btrim(coalesce(p_username, '')));
begin
  if p_user_id is null then
    raise exception 'seat user required';
  end if;
  if clean !~ '^[a-z][a-z0-9_]{2,19}$' then
    raise exception 'invalid username';
  end if;
  if exists (
    select 1 from public.profiles
    where username = clean
      and id <> p_user_id
  ) then
    raise exception 'username taken';
  end if;
  perform pg_catalog.set_config('revision.allow_username_change', 'on', true);
  update public.profiles
  set username = clean
  where id = p_user_id;
  update auth.users
  set
    email = clean || '@learners.localhost',
    raw_user_meta_data = pg_catalog.jsonb_set(
      coalesce(raw_user_meta_data, '{}'::jsonb),
      '{username}',
      pg_catalog.to_jsonb(clean),
      true
    )
  where id = p_user_id;
end;
$$;

revoke all on function public.admin_rename_seat_user(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_rename_seat_user(uuid, text) to service_role;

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
  if clean in ('abc_tutoring', 'abc-tutoring', 'abc_student') or clean ~ '^abc_p6_[0-9]{2,3}$' then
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
  update public.tutoring_seats
  set username = clean,
      updated_at = pg_catalog.now()
  where user_id = uid;
  return clean;
end;
$$;

revoke all on function public.change_username(text) from public, anon, authenticated;
grant execute on function public.change_username(text) to authenticated;
