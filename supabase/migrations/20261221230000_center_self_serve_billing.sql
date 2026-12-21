-- Self-serve tutoring-center signup and monthly Billing prices.
-- Each seat quantity has its own monthly amount. Amounts stay empty until they are set.
-- A missing amount is not a price, and checkout must not start.

create table if not exists public.center_seat_prices (
  seat_count integer primary key,
  monthly_hkd numeric(10, 2),
  airwallex_price_id text,
  updated_at timestamptz not null default pg_catalog.now(),
  constraint center_seat_prices_count check (seat_count between 1 and 200),
  constraint center_seat_prices_amount check (monthly_hkd is null or monthly_hkd > 0),
  constraint center_seat_prices_airwallex check (
    airwallex_price_id is null or airwallex_price_id ~ '^pri_[A-Za-z0-9]+$'
  )
);

comment on table public.center_seat_prices is
  'Monthly HKD price for one tutoring-center seat quantity. Leave monthly_hkd empty until the amount is decided.';

create table if not exists public.center_signups (
  id uuid primary key default gen_random_uuid(),
  center_name text not null,
  contact_name text not null,
  email text not null,
  phone text not null,
  address text not null,
  seat_count integer not null,
  admin_username text not null,
  monthly_hkd numeric(10, 2),
  checkout_id text,
  subscription_id text,
  status text not null default 'started',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint center_signups_name check (char_length(center_name) between 1 and 80),
  constraint center_signups_contact check (char_length(contact_name) between 1 and 80),
  constraint center_signups_email check (char_length(email) between 3 and 254),
  constraint center_signups_phone check (char_length(phone) between 8 and 20),
  constraint center_signups_address check (char_length(address) between 1 and 200),
  constraint center_signups_seats check (seat_count between 1 and 200),
  constraint center_signups_admin check (admin_username ~ '^[a-z][a-z0-9_]{2,19}$'),
  constraint center_signups_status check (status in ('started', 'checkout', 'paid', 'failed'))
);

comment on table public.center_signups is
  'A tutoring center that filled in the self-serve page. Card details stay with Airwallex.';

alter table public.center_seat_prices enable row level security;
alter table public.center_signups enable row level security;

revoke all on public.center_seat_prices from public, anon, authenticated;
revoke all on public.center_signups from public, anon, authenticated;

grant select, insert, update, delete on public.center_seat_prices to service_role;
grant select, insert, update, delete on public.center_signups to service_role;
