-- Save the amount charged, the currency, the plan name, the list price,
-- and the coupon amount when a real payment is received.
-- A preview receipt is not a payment, so it is not stored here.
-- Book and unit stay on the grant, as the codes already saved.

alter table private.practice_payment
  add column amount_charged numeric(10, 2),
  add column currency text,
  add column plan_name text,
  add column list_price numeric(10, 2),
  add column coupon_amount numeric(10, 2);

alter table private.practice_payment
  add constraint practice_payment_amount_charged check (
    amount_charged is null or (amount_charged >= 0 and amount_charged <= 99999999.99)
  ),
  add constraint practice_payment_list_price check (
    list_price is null or (list_price >= 0 and list_price <= 99999999.99)
  ),
  add constraint practice_payment_coupon_amount check (
    coupon_amount is null or (coupon_amount >= 0 and coupon_amount <= 99999999.99)
  ),
  add constraint practice_payment_currency check (
    currency is null or currency ~ '^[A-Z]{3}$'
  ),
  add constraint practice_payment_plan_name check (
    plan_name is null or char_length(plan_name) between 1 and 40
  );

comment on column private.practice_payment.amount_charged is
  'The amount charged, saved when this payment is received.';

comment on column private.practice_payment.currency is
  'The currency of the amount charged, such as HKD.';

comment on column private.practice_payment.plan_name is
  'The plan name shown for this payment.';

comment on column private.practice_payment.list_price is
  'The list price of the plan, saved when this payment is received.';

comment on column private.practice_payment.coupon_amount is
  'The coupon amount taken off this payment. Zero when no coupon was used.';

drop function if exists public.practice_settle(text, uuid, text, text, boolean, text, text, text, text, text, integer);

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
  start_unit integer default 1,
  amount_charged numeric default null,
  currency text default null,
  plan_name text default null,
  list_price numeric default null,
  coupon_amount numeric default null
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
  charged numeric(10, 2) := case
    when amount_charged is null or amount_charged < 0 or amount_charged > 99999999.99 then null
    else round(amount_charged, 2)
  end;
  money_code text := upper(btrim(coalesce(currency, '')));
  named text := btrim(coalesce(plan_name, ''));
  listed numeric(10, 2) := case
    when list_price is null or list_price < 0 or list_price > 99999999.99 then null
    else round(list_price, 2)
  end;
  cut numeric(10, 2) := case
    when coupon_amount is null or coupon_amount < 0 or coupon_amount > 99999999.99 then null
    else round(coupon_amount, 2)
  end;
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
  if money_code !~ '^[A-Z]{3}$' then
    money_code := null;
  end if;
  if named = '' or char_length(named) > 40 then
    named := null;
  end if;
  if exists (
    select 1 from private.practice_payment where practice_payment.payment_id = paid
  ) then
    return exists (
      select 1
      from private.practice_grant as opened
      where opened.payment_id = paid
        and opened.user_id = payer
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
  insert into private.practice_payment (
    payment_id,
    user_id,
    coupon,
    friend_code,
    live,
    amount_charged,
    currency,
    plan_name,
    list_price,
    coupon_amount
  )
  values (paid, payer, kind, friend, is_live, charged, money_code, named, listed, cut)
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

revoke all on function public.practice_settle(text, uuid, text, text, boolean, text, text, text, text, text, integer, numeric, text, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.practice_settle(text, uuid, text, text, boolean, text, text, text, text, text, integer, numeric, text, text, numeric, numeric) to service_role;

create or replace function public.practice_payment_facts(
  payment_id text,
  payer uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  paid text := coalesce(payment_id, '');
  found private.practice_payment;
begin
  if paid !~ '^int_[A-Za-z0-9]+$' or payer is null then
    return null;
  end if;
  select * into found
  from private.practice_payment
  where practice_payment.payment_id = paid
    and practice_payment.user_id = payer;
  if found.payment_id is null then
    return null;
  end if;
  return jsonb_build_object(
    'amount_charged', found.amount_charged,
    'currency', found.currency,
    'plan_name', found.plan_name,
    'list_price', found.list_price,
    'coupon_amount', found.coupon_amount
  );
end;
$$;

revoke all on function public.practice_payment_facts(text, uuid) from public, anon, authenticated;
grant execute on function public.practice_payment_facts(text, uuid) to service_role;

-- The known payment only. Other rows stay without amounts.
update private.practice_payment as payment
set
  amount_charged = 3,
  currency = 'HKD',
  plan_name = '這一個單元',
  list_price = 38,
  coupon_amount = 35
from public.profiles as profile
where payment.payment_id = 'int_hkpdc7r9chp2b3ys6fq'
  and profile.id = payment.user_id
  and profile.username = 'keroro3a33'
  and payment.amount_charged is null
  and payment.currency is null
  and payment.plan_name is null
  and payment.list_price is null
  and payment.coupon_amount is null;

notify pgrst, 'reload schema';
