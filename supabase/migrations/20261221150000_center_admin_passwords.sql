-- Center admins and the site admin can see seat passwords.
-- Reset clears the student name, username, and password so the seat can be reused.
-- Site editors can read every tutoring center.
-- Seat rows are not sign-in accounts.

alter table public.tutoring_seats
  add column if not exists password text not null default '';

alter table public.tutoring_seats
  drop constraint if exists tutoring_seats_username;

alter table public.tutoring_seats
  add constraint tutoring_seats_username
  check (username = '' or username ~ '^[a-z][a-z0-9_]{2,19}$');

alter table public.tutoring_seats
  drop constraint if exists tutoring_seats_username_unique;

drop index if exists public.tutoring_seats_username_unique;
create unique index tutoring_seats_username_unique
  on public.tutoring_seats (username)
  where username <> '';

alter table public.tutoring_seats
  drop constraint if exists tutoring_seats_password;

alter table public.tutoring_seats
  add constraint tutoring_seats_password
  check (char_length(password) <= 72);

comment on table public.tutoring_seats is
  'One P6 seat for a tutoring center. The center admin and the site admin can see the password.';

comment on column public.tutoring_seats.password is
  'Seat password shown on the center admin and the site admin. Empty after Reset.';

drop policy if exists tutoring_centers_editor_read on public.tutoring_centers;
create policy tutoring_centers_editor_read
  on public.tutoring_centers
  for select
  to authenticated
  using (public.is_content_editor());

drop policy if exists tutoring_seats_editor_read on public.tutoring_seats;
create policy tutoring_seats_editor_read
  on public.tutoring_seats
  for select
  to authenticated
  using (public.is_content_editor());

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
  if clean in ('abc_tutoring', 'abc-tutoring') or clean ~ '^abc_p6_[0-9]{2}$' then
    raise exception 'username taken';
  end if;
  if exists (
    select 1 from public.tutoring_seats
    where username = clean
  ) then
    raise exception 'username taken';
  end if;
  if exists (
    select 1 from public.tutoring_seats
    where user_id = uid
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
  set password = clean,
      password_set = true,
      updated_at = pg_catalog.now()
  where user_id = uid;
  return found;
end;
$$;

revoke all on function public.save_own_seat_password(text) from public, anon;
grant execute on function public.save_own_seat_password(text) to authenticated;
