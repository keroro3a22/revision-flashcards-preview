-- An invite coupon goes to the owner of the code.
-- The account that types the code does not receive one.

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
  if owner is null and sample then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '測試碼沒有主人。別人輸入你的邀請碼，你才會得到邀請券。');
  end if;
  if owner is null then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼找不到。');
  end if;
  if exists (
    select 1 from private.practice_code_redeem
    where user_id = uid and practice_code_redeem.code = clean
  ) then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼你已經兌換過。');
  end if;
  update private.practice_wallet
    set invite_left = invite_left + 1
    where user_id = owner
      and invite_left < 10;
  if not found then
    return private.practice_view(uid) || jsonb_build_object('ok', false, 'message', '這個邀請碼的主人已經有 10 張邀請券。');
  end if;
  insert into private.practice_code_redeem (user_id, code) values (uid, clean);
  return private.practice_view(uid) || jsonb_build_object('ok', true, 'message', '已兌換。這張 HK$15 邀請券給了邀請碼的主人。');
end;
$$;
