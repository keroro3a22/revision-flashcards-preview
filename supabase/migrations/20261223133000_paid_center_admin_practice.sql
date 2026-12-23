-- A paid center teacher can open the same P6 practice as that center's students.
-- The abc-tutoring demo stays on its demo locks.

create or replace function public.is_paid_center_admin()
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
      and c.slug <> 'abc-tutoring'
  );
$$;

revoke all on function public.is_paid_center_admin() from public, anon;
grant execute on function public.is_paid_center_admin() to authenticated;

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
  if (public.is_center_student() or public.is_paid_center_admin()) and clean_level = 'p6' then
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

revoke all on function public.practice_open(text, text, text, text, integer) from public;
grant execute on function public.practice_open(text, text, text, text, integer) to authenticated;
