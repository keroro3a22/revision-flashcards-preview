-- One welcome coupon, up to ten invite coupons, and two free practice opens.
-- The site never reads these tables directly. It calls the functions below.

create table private.practice_wallet (
  user_id uuid primary key references auth.users (id) on delete cascade,
  invite_code text not null,
  welcome_left smallint not null default 1,
  invite_left smallint not null default 0,
  gift_left smallint not null default 2,
  constraint practice_wallet_code_unique unique (invite_code),
  constraint practice_wallet_code_format check (invite_code ~ '^[A-Z0-9]{6}$'),
  constraint practice_wallet_welcome check (welcome_left between 0 and 1),
  constraint practice_wallet_invite check (invite_left between 0 and 10),
  constraint practice_wallet_gift check (gift_left between 0 and 2)
);

create table private.practice_gift_open (
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null,
  primary key (user_id, item),
  constraint practice_gift_item check (
    char_length(item) between 8 and 160
    and item ~ '^practice/[a-z0-9/?=&.-]{1,150}$'
    and item !~ '\.\.'
  )
);

create table private.practice_payment (
  payment_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  coupon text not null default '',
  friend_code text not null default '',
  created_at timestamptz not null default pg_catalog.now(),
  constraint practice_payment_id check (payment_id ~ '^int_[A-Za-z0-9]+$'),
  constraint practice_payment_coupon check (coupon in ('', 'welcome', 'invite'))
);

alter table private.practice_wallet enable row level security;
alter table private.practice_gift_open enable row level security;
alter table private.practice_payment enable row level security;

revoke all on private.practice_wallet from public, anon, authenticated;
revoke all on private.practice_gift_open from public, anon, authenticated;
revoke all on private.practice_payment from public, anon, authenticated;

create or replace function private.practice_code(id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(substr(md5(id::text), 1, 6));
$$;

create or replace function private.practice_ensure(uid uuid)
returns private.practice_wallet
language plpgsql
security definer
set search_path = ''
as $$
declare
  found private.practice_wallet;
  code text;
begin
  select * into found from private.practice_wallet where user_id = uid;
  if found.user_id is not null then
    return found;
  end if;
  code := private.practice_code(uid);
  if exists (
    select 1 from private.practice_wallet where invite_code = code
  ) then
    code := upper(substr(md5(uid::text || ':2'), 1, 6));
  end if;
  insert into private.practice_wallet (user_id, invite_code)
  values (uid, code);
  select * into found from private.practice_wallet where user_id = uid;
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
begin
  found := private.practice_ensure(uid);
  select coalesce(jsonb_agg(item order by item), '[]'::jsonb)
    into opened
  from private.practice_gift_open
  where user_id = uid;
  return jsonb_build_object(
    'inviteCode', found.invite_code,
    'welcome', found.welcome_left,
    'invite', found.invite_left,
    'gift', found.gift_left,
    'opened', opened
  );
end;
$$;

create or replace function public.practice_offers()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  return private.practice_view(uid);
end;
$$;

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
  if uid is null or char_length(clean) <> 6 then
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

create or replace function public.practice_use_gift(item text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean text := coalesce(item, '');
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if clean !~ '^practice/[a-z0-9/?=&.-]{1,150}$' or clean ~ '\.\.' or char_length(clean) > 160 then
    raise exception 'bad item';
  end if;
  perform private.practice_ensure(uid);
  if not exists (
    select 1 from private.practice_gift_open where user_id = uid and item = clean
  ) then
    update private.practice_wallet
      set gift_left = gift_left - 1
      where user_id = uid
        and gift_left > 0;
    if found then
      insert into private.practice_gift_open (user_id, item) values (uid, clean);
    end if;
  end if;
  return private.practice_view(uid);
end;
$$;

create or replace function public.practice_settle(
  payment_id text,
  payer uuid,
  coupon text,
  friend_code text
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
  inviter uuid;
begin
  if paid !~ '^int_[A-Za-z0-9]+$' or payer is null then
    return;
  end if;
  if kind <> 'welcome' and kind <> 'invite' then
    kind := '';
  end if;
  if char_length(friend) <> 6 then
    friend := '';
  end if;
  insert into private.practice_payment (payment_id, user_id, coupon, friend_code)
  values (paid, payer, kind, friend)
  on conflict do nothing;
  if not found then
    return;
  end if;
  perform private.practice_ensure(payer);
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
  end if;
  if friend = '' then
    return;
  end if;
  select user_id into inviter
  from private.practice_wallet
  where invite_code = friend
    and user_id <> payer;
  if inviter is null then
    return;
  end if;
  update private.practice_wallet
    set invite_left = invite_left + 1
    where user_id = payer
      and invite_left < 10;
  update private.practice_wallet
    set invite_left = invite_left + 1
    where user_id = inviter
      and invite_left < 10;
end;
$$;

revoke all on function public.practice_offers() from public, anon;
revoke all on function public.practice_friend_ok(text) from public, anon;
revoke all on function public.practice_use_gift(text) from public, anon;
revoke all on function public.practice_settle(text, uuid, text, text) from public, anon, authenticated;

grant execute on function public.practice_offers() to authenticated;
grant execute on function public.practice_friend_ok(text) to authenticated;
grant execute on function public.practice_use_gift(text) to authenticated;
grant execute on function public.practice_settle(text, uuid, text, text) to service_role;
