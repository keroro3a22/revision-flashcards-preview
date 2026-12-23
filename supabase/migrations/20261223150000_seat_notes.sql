-- Teachers can keep a short note beside each student name on the seat list.

alter table public.tutoring_seats
  add column if not exists notes text not null default '';

alter table public.tutoring_seats
  drop constraint if exists tutoring_seats_notes;

alter table public.tutoring_seats
  add constraint tutoring_seats_notes
  check (char_length(notes) <= 200);

grant select (notes) on public.tutoring_seats to authenticated, service_role;
grant update (notes) on public.tutoring_seats to service_role;

comment on column public.tutoring_seats.notes is
  'Teacher note shown to the right of the student name on the center admin and the site admin.';
