-- Contact form asks for an email address instead of a name.

drop function public.submit_feedback(text, text, text, text);

alter table public.feedback
  add column email text not null default '';

alter table public.feedback
  add constraint feedback_email_check check (
    email = ''
    or (
      char_length(email) <= 254
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    )
  );

create or replace function public.submit_feedback(
  p_email text,
  p_username text,
  p_topic text,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_email text := lower(left(btrim(coalesce(p_email, '')), 254));
  clean_user text := lower(left(btrim(coalesce(p_username, '')), 20));
  clean_topic text := btrim(coalesce(p_topic, 'other'));
  clean_message text := btrim(coalesce(p_message, ''));
  recent integer;
begin
  if clean_topic not in ('account', 'payment', 'privacy', 'other') then
    clean_topic := 'other';
  end if;
  if char_length(clean_message) < 2 or char_length(clean_message) > 2000 then
    raise exception 'message length';
  end if;
  if clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'email';
  end if;
  if clean_user <> '' and clean_user !~ '^[a-z][a-z0-9_]{2,19}$' then
    raise exception 'username';
  end if;
  select count(*) into recent
    from public.feedback
    where created_at > now() - interval '10 minutes';
  if recent >= 20 then
    raise exception 'busy';
  end if;
  select count(*) into recent
    from public.feedback
    where message = clean_message
      and created_at > now() - interval '1 hour';
  if recent >= 3 then
    raise exception 'busy';
  end if;
  insert into public.feedback (email, username, topic, message)
  values (clean_email, clean_user, clean_topic, clean_message);
end;
$$;

revoke all on function public.submit_feedback(text, text, text, text) from public;
grant execute on function public.submit_feedback(text, text, text, text) to anon, authenticated;
