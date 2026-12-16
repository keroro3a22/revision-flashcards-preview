-- Editors can read real practice payments for the orders page.
-- Money columns may arrive in a separate change. This reads them when they
-- are present and leaves that fact blank when a column is not there yet.

create or replace function public.practice_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  amount_names text[] := array['amount_charged', 'charged_amount', 'amount_hkd', 'paid_amount', 'charged', 'amount'];
  currency_names text[] := array['currency', 'currency_code'];
  plan_names text[] := array['plan_name', 'plan'];
  list_names text[] := array['list_price', 'list_hkd', 'price_list', 'list_amount'];
  coupon_names text[] := array['coupon_amount', 'coupon_hkd', 'discount_amount', 'off_amount'];
  amount_col text;
  currency_col text;
  plan_col text;
  list_col text;
  coupon_col text;
  amount_sql text := 'null::numeric';
  currency_sql text := 'null::text';
  plan_sql text := 'null::text';
  list_sql text := 'null::numeric';
  coupon_sql text := 'null::numeric';
  query text;
  result jsonb;
begin
  if (select auth.uid()) is null or not public.is_content_editor() then
    return jsonb_build_object('allowed', false);
  end if;

  select c.column_name into amount_col
  from information_schema.columns as c
  where c.table_schema = 'private'
    and c.table_name = 'practice_payment'
    and c.column_name = any (amount_names)
  order by pg_catalog.array_position(amount_names, c.column_name)
  limit 1;

  select c.column_name into currency_col
  from information_schema.columns as c
  where c.table_schema = 'private'
    and c.table_name = 'practice_payment'
    and c.column_name = any (currency_names)
  order by pg_catalog.array_position(currency_names, c.column_name)
  limit 1;

  select c.column_name into plan_col
  from information_schema.columns as c
  where c.table_schema = 'private'
    and c.table_name = 'practice_payment'
    and c.column_name = any (plan_names)
  order by pg_catalog.array_position(plan_names, c.column_name)
  limit 1;

  select c.column_name into list_col
  from information_schema.columns as c
  where c.table_schema = 'private'
    and c.table_name = 'practice_payment'
    and c.column_name = any (list_names)
  order by pg_catalog.array_position(list_names, c.column_name)
  limit 1;

  select c.column_name into coupon_col
  from information_schema.columns as c
  where c.table_schema = 'private'
    and c.table_name = 'practice_payment'
    and c.column_name = any (coupon_names)
  order by pg_catalog.array_position(coupon_names, c.column_name)
  limit 1;

  if amount_col is not null then
    amount_sql := format($money$case
      when pay.%1$I is null or btrim(pay.%1$I::text) = '' then null
      when btrim(pay.%1$I::text) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(pay.%1$I::text)::numeric
      else null
    end$money$, amount_col);
  end if;
  if currency_col is not null then
    currency_sql := format($text$nullif(btrim(pay.%1$I::text), '')$text$, currency_col);
  end if;
  if plan_col is not null then
    plan_sql := format($text$nullif(btrim(pay.%1$I::text), '')$text$, plan_col);
  end if;
  if list_col is not null then
    list_sql := format($money$case
      when pay.%1$I is null or btrim(pay.%1$I::text) = '' then null
      when btrim(pay.%1$I::text) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(pay.%1$I::text)::numeric
      else null
    end$money$, list_col);
  end if;
  if coupon_col is not null then
    coupon_sql := format($money$case
      when pay.%1$I is null or btrim(pay.%1$I::text) = '' then null
      when btrim(pay.%1$I::text) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(pay.%1$I::text)::numeric
      else null
    end$money$, coupon_col);
  end if;

  query := format($orders$
    with payment as (
      select
        pay.payment_id,
        pay.created_at,
        pay.user_id,
        profile.username,
        %s as charged,
        %s as currency,
        %s as plan_name,
        %s as list_price,
        %s as coupon_amount
      from private.practice_payment as pay
      left join public.profiles as profile on profile.id = pay.user_id
      where pay.live
    ),
    book as (
      select
        opened.payment_id,
        opened.book as publisher,
        opened.edition,
        opened.level,
        opened.term,
        opened.until_on,
        pg_catalog.array_agg(opened.unit order by opened.unit) as units
      from private.practice_grant as opened
      where opened.payment_id in (select payment.payment_id from payment)
      group by opened.payment_id, opened.book, opened.edition, opened.level, opened.term, opened.until_on
    )
    select jsonb_build_object(
      'allowed', true,
      'orders', coalesce((
        select jsonb_agg(jsonb_build_object(
          'at', payment.created_at,
          'username', coalesce(payment.username, ''),
          'charged', payment.charged,
          'currency', payment.currency,
          'plan', payment.plan_name,
          'listPrice', payment.list_price,
          'couponAmount', payment.coupon_amount,
          'paymentId', payment.payment_id,
          'books', coalesce((
            select jsonb_agg(jsonb_build_object(
              'publisher', book.publisher,
              'edition', book.edition,
              'level', book.level,
              'term', book.term,
              'units', to_jsonb(book.units),
              'openUntil', book.until_on
            ) order by book.publisher, book.edition, book.level, book.term)
            from book
            where book.payment_id = payment.payment_id
          ), '[]'::jsonb)
        ) order by payment.created_at desc)
        from payment
      ), '[]'::jsonb)
    )
  $orders$, amount_sql, currency_sql, plan_sql, list_sql, coupon_sql);

  execute query into result;
  return result;
end;
$$;

revoke all on function public.practice_orders() from public, anon, authenticated;
grant execute on function public.practice_orders() to authenticated;

notify pgrst, 'reload schema';
