-- Teachers can change the center name and logo.
-- The site still sets the browser tab title.
-- Anyone on a center page can read the public name and logo.

alter table public.tutoring_centers
  add column if not exists display_name text,
  add column if not exists logo_url text not null default '';

update public.tutoring_centers
set display_name = slug
where display_name is null or btrim(display_name) = '';

alter table public.tutoring_centers
  alter column display_name set default '',
  alter column display_name set not null;

alter table public.tutoring_centers
  drop constraint if exists tutoring_centers_display_name,
  drop constraint if exists tutoring_centers_logo_url;

alter table public.tutoring_centers
  add constraint tutoring_centers_display_name check (char_length(display_name) <= 80),
  add constraint tutoring_centers_logo_url check (char_length(logo_url) <= 500);

comment on column public.tutoring_centers.display_name is
  'Name shown on the center pages. The site still sets the browser tab title.';
comment on column public.tutoring_centers.logo_url is
  'Public logo URL for the center pages. Empty means the name is shown on its own.';

create or replace function public.center_branding(p_slug text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'slug', c.slug,
    'display_name', coalesce(nullif(btrim(c.display_name), ''), c.slug),
    'logo_url', coalesce(c.logo_url, '')
  )
  from public.tutoring_centers as c
  where c.slug = lower(btrim(coalesce(p_slug, '')));
$$;

revoke all on function public.center_branding(text) from public;
grant execute on function public.center_branding(text) to anon, authenticated, service_role;

insert into storage.buckets (id, name, public)
values ('center-brand', 'center-brand', true)
on conflict (id) do update set public = true;

drop policy if exists center_brand_read on storage.objects;
create policy center_brand_read
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'center-brand');
