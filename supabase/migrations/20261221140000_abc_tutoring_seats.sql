-- abc-tutoring bought 50 P6 seats.
-- The center admin sees the seat list. Passwords are never stored in this table.
-- A seat student can open P6 practice. Other visitors stay on the paid grants.

create table if not exists public.tutoring_centers (
  slug text primary key,
  admin_username text not null,
  seat_count integer not null,
  constraint tutoring_centers_slug check (slug ~ '^[a-z][a-z0-9-]{1,40}$'),
  constraint tutoring_centers_admin check (admin_username ~ '^[a-z][a-z0-9_]{2,19}$'),
  constraint tutoring_centers_seats check (seat_count between 1 and 200)
);

create table if not exists public.tutoring_seats (
  center_slug text not null references public.tutoring_centers (slug) on delete cascade,
  seat_no integer not null,
  student_name text not null default '',
  username text not null,
  user_id uuid references auth.users (id) on delete set null,
  password_set boolean not null default false,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (center_slug, seat_no),
  constraint tutoring_seats_no check (seat_no between 1 and 200),
  constraint tutoring_seats_name check (char_length(student_name) <= 40),
  constraint tutoring_seats_username check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  constraint tutoring_seats_username_unique unique (username)
);

comment on table public.tutoring_seats is
  'One P6 seat for a tutoring center. The password is shown once in the admin page and is not stored here.';

alter table public.tutoring_centers enable row level security;
alter table public.tutoring_seats enable row level security;

revoke all on public.tutoring_centers from public, anon, authenticated;
revoke all on public.tutoring_seats from public, anon, authenticated;

grant select on public.tutoring_centers to authenticated, service_role;
grant select on public.tutoring_seats to authenticated, service_role;
grant update (student_name, updated_at) on public.tutoring_seats to authenticated;
grant insert, update, delete on public.tutoring_centers to service_role;
grant insert, update, delete on public.tutoring_seats to service_role;

create or replace function public.is_center_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles as p
    join public.tutoring_centers as c
      on c.admin_username = p.username
    where p.id = auth.uid()
  );
$$;

create or replace function public.is_center_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tutoring_seats as s
    where s.user_id = auth.uid()
  );
$$;

revoke all on function public.is_center_admin() from public, anon;
revoke all on function public.is_center_student() from public, anon;
grant execute on function public.is_center_admin() to authenticated;
grant execute on function public.is_center_student() to authenticated;

drop policy if exists tutoring_centers_admin_read on public.tutoring_centers;
create policy tutoring_centers_admin_read
  on public.tutoring_centers
  for select
  to authenticated
  using (
    admin_username = (
      select p.username from public.profiles as p where p.id = (select auth.uid())
    )
  );

drop policy if exists tutoring_seats_admin_read on public.tutoring_seats;
create policy tutoring_seats_admin_read
  on public.tutoring_seats
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.tutoring_centers as c
      join public.profiles as p on p.username = c.admin_username
      where c.slug = tutoring_seats.center_slug
        and p.id = (select auth.uid())
    )
  );

drop policy if exists tutoring_seats_admin_name on public.tutoring_seats;
create policy tutoring_seats_admin_name
  on public.tutoring_seats
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.tutoring_centers as c
      join public.profiles as p on p.username = c.admin_username
      where c.slug = tutoring_seats.center_slug
        and p.id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.tutoring_centers as c
      join public.profiles as p on p.username = c.admin_username
      where c.slug = tutoring_seats.center_slug
        and p.id = (select auth.uid())
    )
  );

insert into public.tutoring_centers (slug, admin_username, seat_count)
values ('abc-tutoring', 'abc_tutoring', 50)
on conflict (slug) do update
set admin_username = excluded.admin_username,
    seat_count = excluded.seat_count;

insert into public.tutoring_seats (center_slug, seat_no, username)
select
  'abc-tutoring',
  n,
  'abc_p6_' || lpad(n::text, 2, '0')
from generate_series(1, 50) as n
on conflict (center_slug, seat_no) do nothing;

create or replace function public.practice_open(
  book text,
  series text,
  level text,
  term text,
  unit integer
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean_book text := coalesce(book, '');
  clean_series text := coalesce(series, '');
  clean_level text := coalesce(level, '');
  clean_term text := case when term = 'second' then 'second' else 'first' end;
  edition_id text := case
    when clean_book = 'longman' and clean_series = 'elect' then '2'
    when clean_book = 'oxford' and clean_series = 'oxford' then '1'
    else ''
  end;
  n int := coalesce(unit, 0);
begin
  if uid is null then
    return false;
  end if;
  if public.is_demo_account() then
    return true;
  end if;
  if public.is_center_student() and clean_level = 'p6' then
    return true;
  end if;
  if edition_id = '' then
    return true;
  end if;
  if n = 0 then
    return exists (
      select 1
      from private.practice_grant as opened
      where opened.user_id = uid
        and opened.book = clean_book
        and opened.series = clean_series
        and opened.level = clean_level
        and opened.term = clean_term
        and opened.edition = edition_id
    );
  end if;
  if n < 1 or n > 6 then
    return false;
  end if;
  return exists (
    select 1
    from private.practice_grant as opened
    where opened.user_id = uid
      and opened.book = clean_book
      and opened.series = clean_series
      and opened.level = clean_level
      and opened.term = clean_term
      and opened.unit = n
      and opened.edition = edition_id
  );
end;
$$;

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

revoke all on function public.practice_open(text, text, text, text, integer) from public;
grant execute on function public.practice_open(text, text, text, text, integer) to authenticated;
revoke all on function public.change_username(text) from public, anon, authenticated;
grant execute on function public.change_username(text) to authenticated;
