-- Replace the P6 tutoring-center seat plans with 10, 20, 50, 100, and 200 seats.
-- 25-seat and 150-seat plans are removed. Monthly amounts that changed lose the old Airwallex price id.

delete from public.center_seat_prices
where seat_count in (25, 150);

alter table public.center_seat_prices
  drop constraint if exists center_seat_prices_count;

alter table public.center_seat_prices
  add constraint center_seat_prices_count check (seat_count in (10, 20, 50, 100, 200));

alter table public.center_signups
  drop constraint if exists center_signups_seats;

alter table public.center_signups
  add constraint center_signups_seats check (seat_count in (10, 20, 50, 100, 200));

insert into public.center_seat_prices (seat_count, monthly_hkd, airwallex_price_id)
values
  (10, 280, null),
  (20, 480, null),
  (50, 950, null),
  (100, 1500, null),
  (200, 2200, null)
on conflict (seat_count) do update
set monthly_hkd = excluded.monthly_hkd,
    airwallex_price_id = case
      when public.center_seat_prices.monthly_hkd is distinct from excluded.monthly_hkd then null
      else public.center_seat_prices.airwallex_price_id
    end,
    updated_at = pg_catalog.now();

comment on table public.center_seat_prices is
  'Monthly HKD price for one P6 tutoring-center seat plan. Plans are 10, 20, 50, 100, or 200 seats.';
