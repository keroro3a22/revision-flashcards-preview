-- P6 tutoring-center seat plans are sold in units of 50 seats only.
-- Wu Zeno set the monthly amounts. Airwallex price ids stay empty until Billing can create them.

alter table public.center_seat_prices
  drop constraint if exists center_seat_prices_count;

alter table public.center_seat_prices
  add constraint center_seat_prices_count check (seat_count in (50, 100, 150, 200));

alter table public.center_signups
  drop constraint if exists center_signups_seats;

alter table public.center_signups
  add constraint center_signups_seats check (seat_count in (50, 100, 150, 200));

insert into public.center_seat_prices (seat_count, monthly_hkd, airwallex_price_id)
values
  (50, 950, null),
  (100, 1700, null),
  (150, 2100, null),
  (200, 2400, null)
on conflict (seat_count) do update
set monthly_hkd = excluded.monthly_hkd,
    updated_at = pg_catalog.now();

comment on table public.center_seat_prices is
  'Monthly HKD price for one P6 tutoring-center seat plan. Plans are 50, 100, 150, or 200 seats.';
