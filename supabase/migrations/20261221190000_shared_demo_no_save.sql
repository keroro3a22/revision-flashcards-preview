-- Shared abc-tutoring demo admin and abc_student can stay signed in together.
-- Their progress and seat edits do not write to the backend.
-- Demo practice stays open for Unit 1 only.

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
      and username in ('abc_tutoring', 'abc-tutoring', 'abc_student')
  );
$$;

revoke all on function public.is_shared_demo() from public, anon;
grant execute on function public.is_shared_demo() to authenticated;

create or replace function private.claim_session()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
begin
  if uid is null or sid is null then
    return false;
  end if;
  if not exists (
    select 1
    from auth.sessions as s
    where s.id = sid
      and s.user_id = uid
  ) then
    return false;
  end if;
  if exists (
    select 1
    from private.content_editors as e
    where e.user_id = uid
  ) then
    return true;
  end if;
  if public.is_shared_demo() then
    return true;
  end if;
  delete from auth.sessions as s
  where s.user_id = uid
    and s.id <> sid;
  return true;
end;
$$;

drop policy if exists learner_progress_insert on public.learner_progress;
create policy learner_progress_insert
  on public.learner_progress
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.session_is_current())
    and not public.is_shared_demo()
  );

drop policy if exists learner_progress_update on public.learner_progress;
create policy learner_progress_update
  on public.learner_progress
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.session_is_current())
    and not public.is_shared_demo()
  )
  with check (
    user_id = (select auth.uid())
    and (select private.session_is_current())
    and not public.is_shared_demo()
  );

drop policy if exists tutoring_seats_admin_name on public.tutoring_seats;
create policy tutoring_seats_admin_name
  on public.tutoring_seats
  for update
  to authenticated
  using (
    not public.is_demo_account()
    and exists (
      select 1
      from public.tutoring_centers as c
      join public.profiles as p on p.username = c.admin_username
      where c.slug = tutoring_seats.center_slug
        and p.id = (select auth.uid())
    )
  )
  with check (
    not public.is_demo_account()
    and exists (
      select 1
      from public.tutoring_centers as c
      join public.profiles as p on p.username = c.admin_username
      where c.slug = tutoring_seats.center_slug
        and p.id = (select auth.uid())
    )
  );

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
    return n = 1;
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
