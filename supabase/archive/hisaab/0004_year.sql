-- Shop Hisaab — stage 4: year summary, close year, Home numbers.
-- Year = January–December. A year closes only when every month of it is settled
-- for every karigar; the closing snapshot is permanent (year_closings is locked).

-- How many months of year p_year this karigar must settle in the app
-- (from joining / books start / January, to leaving month / December).
create or replace function months_due_in_year(p_emp uuid, p_year int) returns int
language sql stable set search_path = public as $$
  with b as (
    select
      greatest(make_date(p_year, 1, 1), first_of_month(e.joining_date),
               (select s.books_start_month from app_settings s where s.id = 1)) as f,
      least(make_date(p_year, 12, 1), coalesce(first_of_month(e.left_on), make_date(p_year, 12, 1))) as t
    from employees e where e.id = p_emp
  )
  select case when t < f then 0
              else ((extract(year from t) - extract(year from f)) * 12
                    + extract(month from t) - extract(month from f) + 1)::int end
  from b
$$;

-- Upad baaki on a date (entries dated up to that day).
create or replace function upad_outstanding_on(p_emp uuid, p_date date) returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(case when kind in ('given', 'opening_balance') then amount else -amount end), 0)
  from upad_entries where employee_id = p_emp and voided_at is null and entry_date <= p_date
$$;

-- One row per karigar who has months in the year: the closing snapshot if the
-- year is closed, otherwise the totals so far.
create or replace function year_summary(p_year int)
returns table (
  employee_id uuid, name text, is_active boolean, closed boolean,
  months_due int, months_settled int, months_paid int,
  total_earned numeric, total_leave_deduction numeric, total_adjustments numeric,
  total_upad_given numeric, total_upad_recovered_salary numeric, total_upad_returned_cash numeric,
  total_net_payable numeric, total_paid numeric, remaining_payable numeric, upad_outstanding_end numeric
)
language sql stable set search_path = public as $$
  with y as (select make_date(p_year, 1, 1) as y0, make_date(p_year, 12, 31) as y1),
  emp as (
    select e.id, e.name, e.is_active, months_due_in_year(e.id, p_year) as due
    from employees e
  ),
  rec as (
    select r.employee_id,
           count(*)::int as n, count(r.paid_on)::int as n_paid,
           sum(r.earned) as earned, sum(r.leave_deduction) as leave_ded, sum(r.adjustments_total) as adj,
           sum(r.upad_deduction) as upad_cut, sum(r.net_payable) as net,
           coalesce(sum(r.net_payable) filter (where r.paid_on is not null), 0) as paid
    from salary_records r, y
    where r.month between y.y0 and y.y1
    group by r.employee_id
  ),
  upad as (
    select u.employee_id,
           coalesce(sum(u.amount) filter (where u.kind = 'given'), 0) as given,
           coalesce(sum(u.amount) filter (where u.kind = 'cash_return'), 0) as returned
    from upad_entries u, y
    where u.voided_at is null and u.entry_date between y.y0 and y.y1
    group by u.employee_id
  )
  select
    emp.id, emp.name, emp.is_active, yc.id is not null,
    emp.due, coalesce(rec.n, 0), coalesce(rec.n_paid, 0),
    coalesce(yc.total_earned, rec.earned, 0),
    coalesce(yc.total_leave_deduction, rec.leave_ded, 0),
    coalesce(yc.total_adjustments, rec.adj, 0),
    coalesce(yc.total_upad_given, upad.given, 0),
    coalesce(yc.total_upad_recovered_salary, rec.upad_cut, 0),
    coalesce(yc.total_upad_returned_cash, upad.returned, 0),
    coalesce(yc.total_net_payable, rec.net, 0),
    coalesce(yc.total_paid, rec.paid, 0),
    coalesce(yc.remaining_payable, coalesce(rec.net, 0) - coalesce(rec.paid, 0)),
    coalesce(yc.upad_outstanding_carried, upad_outstanding_on(emp.id, (select y1 from y)))
  from emp
  left join rec on rec.employee_id = emp.id
  left join upad on upad.employee_id = emp.id
  left join year_closings yc on yc.employee_id = emp.id and yc.year = p_year
  where emp.due > 0 or rec.n > 0 or yc.id is not null
  order by emp.name
$$;

-- Close a year: every karigar's months must be settled. Saves a permanent
-- snapshot per karigar. Paid / not-paid does not block closing; what is
-- still to pay stays visible as remaining_payable.
create or replace function close_year(p_year int) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_missing text;
  v_n int := 0;
begin
  if not is_shop_user() then
    raise exception 'Not allowed.';
  end if;
  lock table year_closings in exclusive mode;
  if exists (select 1 from year_closings where year = p_year) then
    raise exception 'Year % is already closed.', p_year;
  end if;
  if not exists (select 1 from year_summary(p_year)) then
    raise exception 'Nothing to close in %.', p_year;
  end if;
  select string_agg(s.name || ' (' || (s.months_due - s.months_settled) || ')', ', ' order by s.name)
    into v_missing
  from year_summary(p_year) s
  where s.months_settled < s.months_due;
  if v_missing is not null then
    raise exception 'Settle all months first. Not settled: %', v_missing;
  end if;

  insert into year_closings (
    employee_id, year, total_earned, total_leave_deduction, total_adjustments,
    total_upad_given, total_upad_recovered_salary, total_upad_returned_cash,
    total_net_payable, total_paid, remaining_payable, upad_outstanding_carried
  )
  select s.employee_id, p_year, s.total_earned, s.total_leave_deduction, s.total_adjustments,
         s.total_upad_given, s.total_upad_recovered_salary, s.total_upad_returned_cash,
         s.total_net_payable, s.total_paid, s.remaining_payable, s.upad_outstanding_end
  from year_summary(p_year) s;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Numbers for the Home screen.
--   pagar_due        = settled months not yet marked paid
--   months_to_settle = past months (before this one) still waiting to be settled
create or replace function home_stats()
returns table (pagar_due numeric, unpaid_months int, months_to_settle int)
language sql stable set search_path = public as $$
  select
    (select coalesce(sum(net_payable), 0) from salary_records where paid_on is null),
    (select count(*)::int from salary_records where paid_on is null),
    (select coalesce(sum(greatest(0,
        ((extract(year from t) - extract(year from f)) * 12 + extract(month from t) - extract(month from f) + 1)::int)), 0)::int
     from (
       select next_month_to_settle(e.id) as f,
              least((first_of_month(current_date) - interval '1 month')::date,
                    coalesce(first_of_month(e.left_on), first_of_month(current_date))) as t
       from employees e
     ) x
     where t >= f)
$$;

revoke execute on function year_summary(int) from public, anon;
grant execute on function year_summary(int) to authenticated;
revoke execute on function close_year(int) from public, anon;
grant execute on function close_year(int) to authenticated;
revoke execute on function home_stats() from public, anon;
grant execute on function home_stats() to authenticated;
