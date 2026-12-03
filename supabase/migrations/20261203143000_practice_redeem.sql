-- Redeem an invite code once per account. The coupon is ready straight away.

create table private.practice_sample_code (
  code text primary key,
  constraint practice_sample_code_format check (code ~ '^[A-Z0-9]{6}$')
);

insert into private.practice_sample_code (code) values
  ('SAMP01'), ('SAMP02'), ('SAMP03'), ('SAMP04'), ('SAMP05'),
  ('SAMP06'), ('SAMP07'), ('SAMP08'), ('SAMP09'), ('SAMP10'),
  ('SAMP11'), ('SAMP12'), ('SAMP13'), ('SAMP14'), ('SAMP15');

create table private.practice_code_redeem (
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  primary key (user_id, code),
  constraint practice_code_redeem_format check (code ~ '^[A-Z0-9]{6}$')
);

alter table private.practice_sample_code enable row level security;
alter table private.practice_code_redeem enable row level security;

revoke all on private.practice_sample_code from public, anon, authenticated;
revoke all on private.practice_code_redeem from public, anon, authenticated;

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
  sample boolean := false;
  held smallint;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if char_length(clean) <> 6 then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼找不到。');
  end if;
  perform private.practice_ensure(uid);
  select user_id into owner
  from private.practice_wallet
  where invite_code = clean;
  select exists (
    select 1 from private.practice_sample_code where practice_sample_code.code = clean
  ) into sample;
  if owner = uid then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '不能兌換自己的邀請碼。');
  end if;
  if owner is null and not sample then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼找不到。');
  end if;
  if exists (
    select 1 from private.practice_code_redeem
    where user_id = uid and practice_code_redeem.code = clean
  ) then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼你已經兌換過。');
  end if;
  select invite_left into held from private.practice_wallet where user_id = uid;
  if held >= 10 then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '邀請券已經有 10 張。');
  end if;
  insert into private.practice_code_redeem (user_id, code) values (uid, clean);
  update private.practice_wallet
    set invite_left = invite_left + 1
    where user_id = uid
      and invite_left < 10;
  if owner is not null then
    update private.practice_wallet
      set invite_left = invite_left + 1
      where user_id = owner
        and invite_left < 10;
  end if;
  return private.practice_view(uid) || jsonb_build_object('ok', true, 'message', '已兌換，可以立即使用。');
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
end;
$$;

revoke all on function public.practice_redeem(text) from public, anon;
grant execute on function public.practice_redeem(text) to authenticated;
