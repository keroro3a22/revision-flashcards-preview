-- Demo account abc_tutoring can read every stored card, practice row, page, and paper.
-- Other visitors still see only the published views.

create or replace function public.is_demo_account()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and username in ('abc_tutoring', 'abc-tutoring')
  );
$$;

revoke all on function public.is_demo_account() from public, anon;
grant execute on function public.is_demo_account() to authenticated;

create or replace view public.lesson_cards_demo
with (security_invoker = false) as
select
  book, series, term, level, unit_id, track, n,
  case when status = 'published' and published is not null then published->>'en' else en end as en,
  case when status = 'published' and published is not null then published->>'syllables' else syllables end as syllables,
  case when status = 'published' and published is not null then published->>'zh' else zh end as zh,
  case when status = 'published' and published is not null then published->>'pos' else pos end as pos,
  case when status = 'published' and published is not null then published->>'ex_en' else ex_en end as ex_en,
  case when status = 'published' and published is not null then published->>'ex_zh' else ex_zh end as ex_zh,
  case when status = 'published' and published is not null then published->>'adv_en' else adv_en end as adv_en,
  case when status = 'published' and published is not null then published->>'adv_zh' else adv_zh end as adv_zh,
  case when status = 'published' and published is not null then published->>'highlight' else highlight end as highlight,
  case when status = 'published' and published is not null then published->>'highlight_adv' else highlight_adv end as highlight_adv,
  case when status = 'published' and published is not null then published->>'audio' else audio end as audio,
  case when status = 'published' and published is not null then published->>'img' else img end as img,
  case when status = 'published' and published is not null then published->'img_frame' else img_frame end as img_frame,
  case when status = 'published' and published is not null then coalesce(published->>'video', '') else coalesce(video, '') end as video,
  case when status = 'published' and published is not null then coalesce(published->>'pattern', '') else coalesce(pattern, '') end as pattern,
  case when status = 'published' and published is not null then coalesce(published->>'note_zh', '') else coalesce(note_zh, '') end as note_zh,
  case when status = 'published' and published is not null then coalesce(published->>'cutout', '') = 'true' else false end as cutout,
  case when status = 'published' and published is not null then coalesce(published->>'funfact_on', '') = 'true' else funfact_on end as funfact_on,
  case when status = 'published' and published is not null then coalesce(published->>'funfact_text', '') else coalesce(funfact_text, '') end as funfact_text,
  case when status = 'published' and published is not null then coalesce(published->>'funfact_img', '') else coalesce(funfact_img, '') end as funfact_img,
  case when status = 'published' and published is not null then published->'funfact_frame' else funfact_frame end as funfact_frame
from public.lesson_cards
where public.is_demo_account();

create or replace view public.practice_items_demo
with (security_invoker = false) as
select
  book, series, term, level, unit_id, track, mode, level_name, set_no, n,
  case
    when status = 'published' and published is not null then published
    else coalesce(extra, '{}'::jsonb) || jsonb_build_object(
      'prompt', prompt,
      'sentence', prompt,
      'answer', answer,
      'explain', explain,
      'options', options,
      'set', set_no
    )
  end as published
from public.practice_items
where public.is_demo_account();

create or replace view public.site_pages_demo
with (security_invoker = false) as
select
  book, series, term, level, unit_id, slot,
  case when status = 'published' and published is not null then coalesce(published->>'label', '') else coalesce(label, '') end as label,
  case when status = 'published' and published is not null then coalesce(published->>'note', '') else coalesce(note, '') end as note,
  case when status = 'published' and published is not null then coalesce(published->>'image', '') else coalesce(image, '') end as image,
  case when status = 'published' and published is not null then published->'frame' else image_frame end as frame
from public.site_pages
where public.is_demo_account();

create or replace view public.resources_demo
with (security_invoker = false) as
select
  id, book, series, term, level,
  case when status = 'published' and published is not null then coalesce(published->>'title', '') else coalesce(title, '') end as title,
  case when status = 'published' and published is not null then coalesce(published->>'kind', 'mock-test') else coalesce(kind, 'mock-test') end as kind,
  case when status = 'published' and published is not null then coalesce((published->>'price')::numeric, 0) else coalesce(price, 0) end as price,
  case when status = 'published' and published is not null then coalesce(published->>'note', '') else coalesce(note, '') end as note,
  file_path
from public.resources
where public.is_demo_account();

grant select on public.lesson_cards_demo to authenticated;
grant select on public.practice_items_demo to authenticated;
grant select on public.site_pages_demo to authenticated;
grant select on public.resources_demo to authenticated;

drop policy if exists lesson_inbox_demo_read on storage.objects;
create policy lesson_inbox_demo_read
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'lesson-inbox' and public.is_demo_account());

create or replace function public.practice_open(
  book text,
  series text,
  level text,
  term text,
  unit integer
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean_book text := coalesce(book, '');
  clean_series text := coalesce(series, '');
  clean_level text := coalesce(level, '');
  clean_term text := case when term = 'second' then 'second' else 'first' end;
  edition_id text := case
    when clean_book = 'longman' and clean_series = 'elect' then '2'
    when clean_book = 'oxford' and clean_series = 'oxford' then '1'
    else ''
  end;
  n int := coalesce(unit, 0);
begin
  if uid is null then
    return false;
  end if;
  if public.is_demo_account() then
    return true;
  end if;
  if edition_id = '' then
    return true;
  end if;
  if n = 0 then
    return exists (
      select 1
      from private.practice_grant as opened
      where opened.user_id = uid
        and opened.book = clean_book
        and opened.series = clean_series
        and opened.level = clean_level
        and opened.term = clean_term
        and opened.edition = edition_id
    );
  end if;
  if n < 1 or n > 6 then
    return false;
  end if;
  return exists (
    select 1
    from private.practice_grant as opened
    where opened.user_id = uid
      and opened.book = clean_book
      and opened.series = clean_series
      and opened.level = clean_level
      and opened.term = clean_term
      and opened.unit = n
      and opened.edition = edition_id
  );
end;
$$;
