-- A friend code gives the person who enters it one 15-dollar offer.
-- The code owner receives an invitation coupon only after a real payment.
-- A test payment does not use a coupon and does not give one.

alter table private.practice_wallet
  drop constraint practice_wallet_code_format;

alter table private.practice_wallet
  add constraint practice_wallet_code_format check (
    invite_code ~ '^[A-Z0-9]{6}$'
    or invite_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$'
  );

alter table private.practice_wallet
  add column friend_left smallint not null default 0;

alter table private.practice_wallet
  add constraint practice_wallet_friend check (friend_left between 0 and 1);

alter table private.practice_payment
  drop constraint practice_payment_coupon;

alter table private.practice_payment
  add constraint practice_payment_coupon check (coupon in ('', 'welcome', 'invite', 'friend'));

alter table private.practice_payment
  add column live boolean not null default false;

create table private.practice_referral (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  bound_at timestamptz not null default pg_catalog.now(),
  reward_state text not null default 'waiting',
  reward_payment text not null default '',
  constraint practice_referral_state check (reward_state in ('waiting', 'granted', 'full')),
  constraint practice_referral_not_self check (user_id <> owner_id),
  constraint practice_referral_code check (
    code ~ '^[A-Z0-9]{6}$'
    or code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$'
  )
);

create index practice_referral_owner on private.practice_referral (owner_id);

alter table private.practice_referral enable row level security;

revoke all on private.practice_referral from public, anon, authenticated;

create or replace function private.practice_mint_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  out text := '';
  i int;
  n int;
begin
  for i in 1..8 loop
    n := 1 + (get_byte(extensions.gen_random_bytes(1), 0) % 32);
    out := out || substr(alphabet, n, 1);
  end loop;
  return out;
end;
$$;

revoke all on function private.practice_mint_code() from public;

create or replace function private.practice_ensure(uid uuid)
returns private.practice_wallet
language plpgsql
security definer
set search_path = ''
as $$
declare
  found private.practice_wallet;
  code text;
  i int;
begin
  select * into found from private.practice_wallet where user_id = uid;
  if found.user_id is not null then
    return found;
  end if;
  for i in 1..8 loop
    code := private.practice_mint_code();
    begin
      insert into private.practice_wallet (user_id, invite_code)
      values (uid, code);
      exit;
    exception
      when unique_violation then
        select * into found from private.practice_wallet where user_id = uid;
        if found.user_id is not null then
          return found;
        end if;
    end;
  end loop;
  select * into found from private.practice_wallet where user_id = uid;
  if found.user_id is null then
    raise exception 'invite code';
  end if;
  return found;
end;
$$;

create or replace function private.practice_view(uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  found private.practice_wallet;
  opened jsonb;
  bound text;
  invited int;
  waiting int;
  paid boolean;
begin
  found := private.practice_ensure(uid);
  select coalesce(jsonb_agg(item order by item), '[]'::jsonb)
    into opened
  from private.practice_gift_open
  where user_id = uid;
  select code into bound
  from private.practice_referral
  where user_id = uid;
  select count(*)::int into invited
  from private.practice_referral
  where owner_id = uid
    and reward_state = 'granted';
  select count(*)::int into waiting
  from private.practice_referral
  where owner_id = uid
    and reward_state = 'waiting';
  select exists (
    select 1 from private.practice_payment
    where user_id = uid
      and live
  ) into paid;
  return jsonb_build_object(
    'inviteCode', found.invite_code,
    'welcome', found.welcome_left,
    'invite', found.invite_left,
    'friend', found.friend_left,
    'gift', found.gift_left,
    'opened', opened,
    'boundCode', coalesce(bound, ''),
    'canBind', bound is null and not paid,
    'paid', paid,
    'invited', invited,
    'waiting', waiting
  );
end;
$$;

create or replace function public.practice_redeem(code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  owner uuid;
  capped boolean;
  kept text := '已填好。你多一次 HK' || chr(36) || '15。一張單只用一張券，另一張留到下次。';
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  perform private.practice_ensure(uid);
  if not (
    clean ~ '^[A-Z0-9]{6}$'
    or clean ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$'
  ) then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼找不到。');
  end if;
  if exists (
    select 1 from private.practice_referral where user_id = uid
  ) then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '你已經填過一位朋友的邀請碼。');
  end if;
  if exists (
    select 1 from private.practice_payment
    where user_id = uid
      and live
  ) then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '已付過款，不能再填邀請碼。');
  end if;
  select user_id into owner
  from private.practice_wallet
  where invite_code = clean;
  if owner is null then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼找不到。');
  end if;
  if owner = uid then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '不能填自己的邀請碼。');
  end if;
  begin
    insert into private.practice_referral (user_id, code, owner_id)
    values (uid, clean, owner);
  exception
    when unique_violation then
      return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '你已經填過一位朋友的邀請碼。');
  end;
  update private.practice_wallet
    set friend_left = 1
    where user_id = uid
      and friend_left < 1;
  select invite_left >= 10 into capped
  from private.practice_wallet
  where user_id = owner;
  if capped then
    return private.practice_view(uid) || jsonb_build_object(
      'ok', true,
      'message', kept || '對方的邀請券已滿，所以對方不會再得到券。'
    );
  end if;
  return private.practice_view(uid) || jsonb_build_object(
    'ok', true,
    'message', kept || '對方要等你真正付了錢，才得到一張邀請券。'
  );
end;
$$;

drop function if exists public.practice_settle(text, uuid, text, text);

create or replace function public.practice_settle(
  payment_id text,
  payer uuid,
  coupon text,
  friend_code text,
  live boolean default false
)
returns void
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
    return;
  end if;
  if kind <> 'welcome' and kind <> 'invite' and kind <> 'friend' then
    kind := '';
  end if;
  if char_length(friend) <> 6 and char_length(friend) <> 8 then
    friend := '';
  end if;
  insert into private.practice_payment (payment_id, user_id, coupon, friend_code, live)
  values (paid, payer, kind, friend, is_live)
  on conflict do nothing;
  if not found then
    return;
  end if;
  perform private.practice_ensure(payer);
  if not is_live then
    return;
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
    return;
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
end;
$$;

revoke all on function public.practice_settle(text, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.practice_settle(text, uuid, text, text, boolean) to service_role;

notify pgrst, 'reload schema';

create or replace function public.practice_friend_ok(code text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if uid is null then
    return false;
  end if;
  if not (
    clean ~ '^[A-Z0-9]{6}$'
    or clean ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$'
  ) then
    return false;
  end if;
  return exists (
    select 1
    from private.practice_wallet
    where invite_code = clean
      and user_id <> uid
  );
end;
$$;
