-- Remove the abc_student demo login. Teachers use abc-tutoring only.
-- The 50 demo seats stay table rows and cannot sign in.
-- abc_student stays a reserved name so nobody can take it.

delete from auth.users
where email = 'abc_student@learners.localhost'
   or id in (
     select id from public.profiles where username = 'abc_student'
   );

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
  select false;
$$;

revoke all on function public.is_center_student() from public, anon;
grant execute on function public.is_center_student() to authenticated;

create or replace function public.is_shared_demo()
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
      and username in ('abc_tutoring', 'abc-tutoring')
  );
$$;

revoke all on function public.is_shared_demo() from public, anon;
grant execute on function public.is_shared_demo() to authenticated;
