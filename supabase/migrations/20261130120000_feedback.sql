-- Parent messages from the contact form.
-- Anyone can submit through submit_feedback. Only editors can read or mark them read.

create table public.feedback (
  id bigint generated always as identity primary key,
  name text not null default '',
  username text not null default '',
  topic text not null default 'other',
  message text not null,
  status text not null default 'open',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint feedback_topic_check check (topic in ('account', 'payment', 'privacy', 'other')),
  constraint feedback_status_check check (status in ('open', 'done')),
  constraint feedback_name_check check (char_length(name) <= 60),
  constraint feedback_username_check check (username = '' or username ~ '^[a-z][a-z0-9_]{2,19}$'),
  constraint feedback_message_check check (char_length(message) between 2 and 2000)
);

create index feedback_status_created
  on public.feedback (status, created_at desc);

alter table public.feedback enable row level security;

create policy feedback_editor_select
  on public.feedback
  for select
  to authenticated
  using (public.is_content_editor());

create policy feedback_editor_update
  on public.feedback
  for update
  to authenticated
  using (public.is_content_editor())
  with check (public.is_content_editor());

revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
grant update (status, read_at) on public.feedback to authenticated;

create or replace function public.submit_feedback(
  p_name text,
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
  clean_name text := left(btrim(coalesce(p_name, '')), 60);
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
  insert into public.feedback (name, username, topic, message)
  values (clean_name, clean_user, clean_topic, clean_message);
end;
$$;

revoke all on function public.submit_feedback(text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_feedback(text, text, text, text) to anon, authenticated;
