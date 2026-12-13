-- Recording a payment failed because the book columns shared names with the function arguments.

drop function if exists private.practice_grant_units(uuid, text, text, text, text, text, text, integer);

create or replace function private.practice_grant_units(
  payer uuid,
  payment text,
  p_book text,
  p_series text,
  p_level text,
  p_term text,
  p_plan text,
  start_unit integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hk date := (pg_catalog.now() at time zone 'Asia/Hong_Kong')::date;
  until_on date := private.practice_until(hk);
  term_id text := case when p_term = 'second' then 'second' else 'first' end;
  plan_id text := coalesce(p_plan, '');
  from_unit int := coalesce(start_unit, 1);
  edition_id text := case
    when p_book = 'longman' and p_series = 'elect' then '2'
    when p_book = 'oxford' and p_series = 'oxford' then '1'
    else ''
  end;
  n int;
begin
  if payer is null or payment is null or payment = '' then
    return;
  end if;
  if edition_id = '' then
    return;
  end if;
  if plan_id <> 'unit' and plan_id <> 'semester' and plan_id <> 'year' then
    return;
  end if;
  if from_unit < 1 or from_unit > 6 then
    return;
  end if;
  if plan_id = 'unit' then
    insert into private.practice_grant (user_id, book, series, level, term, unit, edition, until_on, payment_id)
    values (payer, p_book, p_series, p_level, term_id, from_unit, edition_id, until_on, payment)
    on conflict (user_id, book, series, level, term, unit, edition)
    do update set payment_id = excluded.payment_id;
    return;
  end if;
  for n in from_unit..6 loop
    insert into private.practice_grant (user_id, book, series, level, term, unit, edition, until_on, payment_id)
    values (payer, p_book, p_series, p_level, term_id, n, edition_id, until_on, payment)
    on conflict (user_id, book, series, level, term, unit, edition)
    do update set payment_id = excluded.payment_id;
  end loop;
  if plan_id = 'year' and term_id = 'first' then
    for n in 1..6 loop
      insert into private.practice_grant (user_id, book, series, level, term, unit, edition, until_on, payment_id)
      values (payer, p_book, p_series, p_level, 'second', n, edition_id, until_on, payment)
      on conflict (user_id, book, series, level, term, unit, edition)
      do update set payment_id = excluded.payment_id;
    end loop;
  end if;
end;
$$;
