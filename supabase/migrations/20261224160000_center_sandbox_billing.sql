-- Sandbox center billing preview. Kept apart from live center sign-ups and live Airwallex price ids.
-- A sandbox payment does not open a public center website.

create table if not exists public.center_sandbox_seat_prices (
  seat_count integer primary key,
  monthly_hkd numeric(10, 2),
  airwallex_price_id text,
  updated_at timestamptz not null default pg_catalog.now(),
  constraint center_sandbox_seat_prices_count check (seat_count in (10, 20, 50, 100, 200)),
  constraint center_sandbox_seat_prices_amount check (monthly_hkd is null or monthly_hkd > 0),
  constraint center_sandbox_seat_prices_airwallex check (
    airwallex_price_id is null or airwallex_price_id ~ '^pri_[A-Za-z0-9]+$'
  )
);

comment on table public.center_sandbox_seat_prices is
  'Sandbox Airwallex monthly price ids for the center billing preview. Not used by live checkout.';

insert into public.center_sandbox_seat_prices (seat_count, monthly_hkd, airwallex_price_id)
values
  (10, 280, null),
  (20, 480, null),
  (50, 950, null),
  (100, 1500, null),
  (200, 2200, null)
on conflict (seat_count) do nothing;

create table if not exists public.center_sandbox_signups (
  id uuid primary key default gen_random_uuid(),
  center_name text not null,
  contact_name text not null,
  email text not null,
  phone text not null,
  address text not null,
  seat_count integer not null,
  monthly_hkd numeric(10, 2),
  checkout_id text,
  subscription_id text,
  status text not null default 'started',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint center_sandbox_signups_name check (char_length(center_name) between 1 and 80),
  constraint center_sandbox_signups_contact check (char_length(contact_name) between 1 and 80),
  constraint center_sandbox_signups_email check (char_length(email) between 3 and 254),
  constraint center_sandbox_signups_phone check (char_length(phone) between 8 and 20),
  constraint center_sandbox_signups_address check (char_length(address) between 1 and 200),
  constraint center_sandbox_signups_seats check (seat_count in (10, 20, 50, 100, 200)),
  constraint center_sandbox_signups_status check (status in ('started', 'checkout', 'paid', 'failed'))
);

comment on table public.center_sandbox_signups is
  'A sandbox center billing preview. No public center website is opened from these rows.';

alter table public.center_sandbox_seat_prices enable row level security;
alter table public.center_sandbox_signups enable row level security;

revoke all on public.center_sandbox_seat_prices from public, anon, authenticated;
revoke all on public.center_sandbox_signups from public, anon, authenticated;

grant select, insert, update, delete on public.center_sandbox_seat_prices to service_role;
grant select, insert, update, delete on public.center_sandbox_signups to service_role;
