-- One coupon still takes a fixed amount off. The usual amount is HK$15.
-- An account can be given a different amount. This account's coupon is HK$35.

alter table private.practice_wallet
  add column coupon_hkd smallint not null default 15;

alter table private.practice_wallet
  add constraint practice_wallet_coupon_hkd check (coupon_hkd between 0 and 35);

comment on column private.practice_wallet.coupon_hkd is
  'Hong Kong dollars taken off when this account uses one practice coupon.';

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
    'waiting', waiting,
    'off', found.coupon_hkd
  );
end;
$$;

update private.practice_wallet as wallet
  set coupon_hkd = 35
  from public.profiles as profile
  where profile.id = wallet.user_id
    and profile.username = 'keroro3a33';
