-- The free-open function's argument is named item, and so is the saved-open column.
-- That name was ambiguous, so confirming a free open never reduced the count.

create or replace function public.practice_use_gift(item text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean text := coalesce(item, '');
  spent boolean := false;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if clean !~ '^practice/[a-z0-9/?=&.-]{1,150}$' or clean ~ '\.\.' or char_length(clean) > 160 then
    raise exception 'bad item';
  end if;
  perform private.practice_ensure(uid);
  if not exists (
    select 1
    from private.practice_gift_open as opened
    where opened.user_id = uid
      and opened.item = clean
  ) then
    update private.practice_wallet as wallet
      set gift_left = wallet.gift_left - 1
      where wallet.user_id = uid
        and wallet.gift_left > 0;
    spent := found;
    if spent then
      insert into private.practice_gift_open (user_id, item)
      values (uid, clean);
    end if;
  end if;
  return private.practice_view(uid);
end;
$$;
