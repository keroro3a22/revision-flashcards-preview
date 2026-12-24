-- A paid center student can use only a seat within the purchased seat count.
-- Extra seats kept after a later downgrade stay on file and cannot sign in.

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
    join public.tutoring_centers as c
      on c.slug = s.center_slug
    where s.user_id = auth.uid()
      and s.center_slug <> 'abc-tutoring'
      and s.seat_no <= c.seat_count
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
      join public.tutoring_centers as c
        on c.slug = s.center_slug
      where s.user_id = auth.uid()
        and s.center_slug <> 'abc-tutoring'
        and s.seat_no <= c.seat_count
      limit 1
    ),
    json_build_object('role', '', 'slug', '', 'level', '')
  );
$$;

revoke all on function public.my_center_session() from public, anon;
grant execute on function public.my_center_session() to authenticated;
