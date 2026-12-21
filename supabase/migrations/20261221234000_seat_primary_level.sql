-- Each tutoring-center seat belongs to one primary level, such as P6.
-- The current 50 abc-tutoring seats stay on P6. Later levels can use the same table.

alter table public.tutoring_seats
  add column if not exists level text not null default 'p6';

alter table public.tutoring_seats
  drop constraint if exists tutoring_seats_level;

alter table public.tutoring_seats
  add constraint tutoring_seats_level
  check (level in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6'));

update public.tutoring_seats
set level = 'p6',
    updated_at = pg_catalog.now()
where coalesce(level, '') = '';

comment on table public.tutoring_seats is
  'One seat for a tutoring center, grouped by primary level. The center admin and the site admin can see the password.';

comment on column public.tutoring_seats.level is
  'Primary level for this seat, such as p6. Student account pages group seats by this level.';
