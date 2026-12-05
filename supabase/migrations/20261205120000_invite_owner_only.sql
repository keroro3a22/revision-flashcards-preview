-- An invite coupon goes only to the account whose code was entered.
-- The person who types the code does not receive one.
-- A code with no owner, including a sample code, grants nothing.
-- A friend code stored on a payment does not grant a coupon either.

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
  owner_held smallint;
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
  if owner is not null then
    select invite_left into owner_held
    from private.practice_wallet
    where user_id = owner
    for update;
    if owner_held is null then
      return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼找不到。');
    end if;
    if owner_held >= 10 then
      return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '對方的邀請券已經有 10 張，這次沒有兌換。');
    end if;
  end if;
  insert into private.practice_code_redeem (user_id, code) values (uid, clean);
  if owner is not null then
    update private.practice_wallet
      set invite_left = invite_left + 1
      where user_id = owner
        and invite_left < 10;
    if not found then
      raise exception 'invite coupon was not granted';
    end if;
    return private.practice_view(uid) || jsonb_build_object('ok', true, 'message', '已兌換。這張 HK$15 邀請券給了邀請碼的主人。你沒有得到邀請券。');
  end if;
  return private.practice_view(uid) || jsonb_build_object('ok', true, 'message', '已記下。測試碼沒有主人，所以沒有邀請券。');
end;
$$;

revoke all on function public.practice_redeem(text) from public, anon;
grant execute on function public.practice_redeem(text) to authenticated;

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
  -- friend is kept on the payment row. It must not add an invite coupon.
end;
$$;

revoke all on function public.practice_settle(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.practice_settle(text, uuid, text, text) to service_role;
