-- After a real center payment, the site, teacher admin, and P6 seats can be opened.
-- The abc-tutoring demo stays a table-only seat list and is not activated here.
-- The admin password is kept only until the payment return page shows it once.

alter table public.tutoring_centers
  add column if not exists purchased_level text not null default 'p6';

alter table public.tutoring_centers
  drop constraint if exists tutoring_centers_purchased_level;

alter table public.tutoring_centers
  add constraint tutoring_centers_purchased_level
  check (purchased_level in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6'));

comment on column public.tutoring_centers.purchased_level is
  'Primary level this center bought. Students unlock only this level.';

alter table public.center_signups
  add column if not exists site_slug text,
  add column if not exists admin_password_once text,
  add column if not exists credentials_shown_at timestamptz,
  add column if not exists activated_at timestamptz;

alter table public.center_signups
  drop constraint if exists center_signups_site_slug;

alter table public.center_signups
  add constraint center_signups_site_slug
  check (site_slug is null or site_slug ~ '^[a-z][a-z0-9-]{1,40}$');

create unique index if not exists center_signups_site_slug_unique
  on public.center_signups (site_slug)
  where site_slug is not null;

comment on column public.center_signups.admin_password_once is
  'Shown once on the payment return page, then cleared. Not stored on the center row.';

create or replace function public.center_branding(p_slug text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'slug', c.slug,
    'display_name', coalesce(nullif(btrim(c.display_name), ''), c.slug),
    'logo_url', coalesce(c.logo_url, ''),
    'purchased_level', coalesce(c.purchased_level, 'p6')
  )
  from public.tutoring_centers as c
  where c.slug = lower(btrim(coalesce(p_slug, '')));
$$;

revoke all on function public.center_branding(text) from public;
grant execute on function public.center_branding(text) to anon, authenticated, service_role;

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
      and s.center_slug <> 'abc-tutoring'
  );
$$;

revoke all on function public.is_center_student() from public, anon;
grant execute on function public.is_center_student() to authenticated;

create or replace function public.my_center_session()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select json_build_object(
        'role', 'admin',
        'slug', c.slug,
        'level', coalesce(c.purchased_level, 'p6')
      )
      from public.profiles as p
      join public.tutoring_centers as c
        on c.admin_username = p.username
      where p.id = auth.uid()
      limit 1
    ),
    (
      select json_build_object(
        'role', 'student',
        'slug', s.center_slug,
        'level', coalesce(s.level, 'p6')
      )
      from public.tutoring_seats as s
      where s.user_id = auth.uid()
        and s.center_slug <> 'abc-tutoring'
      limit 1
    ),
    json_build_object('role', '', 'slug', '', 'level', '')
  );
$$;

revoke all on function public.my_center_session() from public, anon;
grant execute on function public.my_center_session() to authenticated;
