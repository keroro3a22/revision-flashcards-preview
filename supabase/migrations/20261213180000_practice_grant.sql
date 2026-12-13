-- A successful practice payment opens the units on that account until 31 August.
-- A test payment opens them too. It still does not take real money or use a coupon.

create table private.practice_grant (
  user_id uuid not null references auth.users (id) on delete cascade,
  book text not null,
  series text not null,
  level text not null,
  term text not null,
  unit smallint not null,
  until_on date not null,
  payment_id text not null,
  primary key (user_id, book, series, level, term, unit),
  constraint practice_grant_term check (term in ('first', 'second')),
  constraint practice_grant_unit check (unit between 1 and 6),
  constraint practice_grant_book check (
    (book = 'oxford' and series = 'oxford' and level = 'p6')
    or (book = 'longman' and series = 'elect' and level = 'p6')
  )
);

alter table private.practice_grant enable row level security;

revoke all on table private.practice_grant from public, anon, authenticated;

create or replace function private.practice_until(paid_on date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when pg_catalog.date_part('month', paid_on)::int >= 8
      then pg_catalog.make_date(pg_catalog.date_part('year', paid_on)::int + 1, 8, 31)
    else pg_catalog.make_date(pg_catalog.date_part('year', paid_on)::int, 8, 31)
  end;
$$;

revoke all on function private.practice_until(date) from public, anon, authenticated;

create or replace function private.practice_grant_units(
  payer uuid,
  payment text,
  book text,
  series text,
  level text,
  term text,
  plan text,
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
  term_id text := case when term = 'second' then 'second' else 'first' end;
  plan_id text := coalesce(plan, '');
  from_unit int := coalesce(start_unit, 1);
  n int;
begin
  if payer is null or payment is null or payment = '' then
    return;
  end if;
  if not (
    (book = 'oxford' and series = 'oxford' and level = 'p6')
    or (book = 'longman' and series = 'elect' and level = 'p6')
  ) then
    return;
  end if;
  if plan_id <> 'unit' and plan_id <> 'semester' and plan_id <> 'year' then
    return;
  end if;
  if from_unit < 1 or from_unit > 6 then
    return;
  end if;
  if plan_id = 'unit' then
    insert into private.practice_grant (user_id, book, series, level, term, unit, until_on, payment_id)
    values (payer, book, series, level, term_id, from_unit, until_on, payment)
    on conflict (user_id, book, series, level, term, unit)
    do update set
      until_on = greatest(private.practice_grant.until_on, excluded.until_on),
      payment_id = excluded.payment_id;
    return;
  end if;
  for n in from_unit..6 loop
    insert into private.practice_grant (user_id, book, series, level, term, unit, until_on, payment_id)
    values (payer, book, series, level, term_id, n, until_on, payment)
    on conflict (user_id, book, series, level, term, unit)
    do update set
      until_on = greatest(private.practice_grant.until_on, excluded.until_on),
      payment_id = excluded.payment_id;
  end loop;
  if plan_id = 'year' and term_id = 'first' then
    for n in 1..6 loop
      insert into private.practice_grant (user_id, book, series, level, term, unit, until_on, payment_id)
      values (payer, book, series, level, 'second', n, until_on, payment)
      on conflict (user_id, book, series, level, term, unit)
      do update set
        until_on = greatest(private.practice_grant.until_on, excluded.until_on),
        payment_id = excluded.payment_id;
    end loop;
  end if;
end;
$$;

revoke all on function private.practice_grant_units(uuid, text, text, text, text, text, text, integer) from public, anon, authenticated;

drop function if exists public.practice_settle(text, uuid, text, text, boolean);

create or replace function public.practice_settle(
  payment_id text,
  payer uuid,
  coupon text,
  friend_code text,
  live boolean default false,
  book text default '',
  series text default '',
  level text default '',
  term text default '',
  plan text default '',
  start_unit integer default 1
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  paid text := coalesce(payment_id, '');
  kind text := coalesce(coupon, '');
  friend text := upper(regexp_replace(coalesce(friend_code, ''), '[^A-Za-z0-9]', '', 'g'));
  is_live boolean := coalesce(live, false);
  owner uuid;
  state text;
begin
  if paid !~ '^int_[A-Za-z0-9]+$' or payer is null then
    return false;
  end if;
  if kind <> 'welcome' and kind <> 'invite' and kind <> 'friend' then
    kind := '';
  end if;
  if char_length(friend) <> 6 and char_length(friend) <> 8 then
    friend := '';
  end if;
  if exists (
    select 1 from private.practice_payment where practice_payment.payment_id = paid
  ) then
    return exists (
      select 1
      from private.practice_grant as opened
      where opened.payment_id = paid
        and opened.user_id = payer
        and opened.until_on >= (pg_catalog.now() at time zone 'Asia/Hong_Kong')::date
    );
  end if;
  perform private.practice_ensure(payer);
  perform private.practice_grant_units(payer, paid, book, series, level, term, plan, start_unit);
  if not exists (
    select 1
    from private.practice_grant as opened
    where opened.payment_id = paid
      and opened.user_id = payer
  ) then
    return false;
  end if;
  insert into private.practice_payment (payment_id, user_id, coupon, friend_code, live)
  values (paid, payer, kind, friend, is_live)
  on conflict do nothing;
  if not is_live then
    return true;
  end if;
  if kind = 'welcome' then
    update private.practice_wallet
      set welcome_left = welcome_left - 1
      where user_id = payer
        and welcome_left > 0;
  elsif kind = 'invite' then
    update private.practice_wallet
      set invite_left = invite_left - 1
      where user_id = payer
        and invite_left > 0;
  elsif kind = 'friend' then
    update private.practice_wallet
      set friend_left = friend_left - 1
      where user_id = payer
        and friend_left > 0;
  end if;
  select owner_id, reward_state into owner, state
  from private.practice_referral
  where user_id = payer
  for update;
  if owner is null or state <> 'waiting' then
    return true;
  end if;
  update private.practice_wallet
    set invite_left = invite_left + 1
    where user_id = owner
      and invite_left < 10;
  if found then
    update private.practice_referral
      set reward_state = 'granted',
          reward_payment = paid
      where user_id = payer;
  else
    update private.practice_referral
      set reward_state = 'full',
          reward_payment = paid
      where user_id = payer;
  end if;
  return true;
end;
$$;

revoke all on function public.practice_settle(text, uuid, text, text, boolean, text, text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.practice_settle(text, uuid, text, text, boolean, text, text, text, text, text, integer) to service_role;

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
  n int := coalesce(unit, 0);
  today date := (pg_catalog.now() at time zone 'Asia/Hong_Kong')::date;
begin
  if uid is null then
    return false;
  end if;
  if not (
    (clean_book = 'oxford' and clean_series = 'oxford' and clean_level = 'p6')
    or (clean_book = 'longman' and clean_series = 'elect' and clean_level = 'p6')
  ) then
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
        and opened.until_on >= today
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
      and opened.until_on >= today
  );
end;
$$;

revoke all on function public.practice_open(text, text, text, text, integer) from public;
grant execute on function public.practice_open(text, text, text, text, integer) to authenticated;

notify pgrst, 'reload schema';
