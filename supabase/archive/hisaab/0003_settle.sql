-- Shop Hisaab — stage 3: monthly calculation, settle, mark paid.
-- Rules: REQUIREMENTS.md → Salary. All money maths happens here, never in the app.

-- ─────────────────────────────────────────────────────────────
-- Where the books start. Months before this are not settled in the app
-- (old employees' earlier years stay in the paper book).
-- Can be changed only until the first month is settled.
-- ─────────────────────────────────────────────────────────────
alter table app_settings
  add column if not exists books_start_month date not null default date_trunc('month', current_date)::date
  check (books_start_month = date_trunc('month', books_start_month)::date);

create or replace function guard_settings() returns trigger
language plpgsql as $$
begin
  if new.books_start_month is distinct from old.books_start_month
     and exists (select 1 from salary_records) then
    raise exception 'A month is already settled, so the start month cannot change.';
  end if;
  return new;
end $$;
drop trigger if exists app_settings_guard on app_settings;
create trigger app_settings_guard before update on app_settings
  for each row execute function guard_settings();

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────
create or replace function month_end(d date) returns date
language sql immutable as $$ select (date_trunc('month', d) + interval '1 month - 1 day')::date $$;

create or replace function salary_on(p_emp uuid, p_month date) returns numeric
language sql stable set search_path = public as $$
  select st.monthly_salary from salary_terms st
  where st.employee_id = p_emp and st.effective_month <= first_of_month(p_month)
  order by st.effective_month desc limit 1
$$;

-- The next month this employee must settle (months go in order, no gaps).
create or replace function next_month_to_settle(p_emp uuid) returns date
language sql stable set search_path = public as $$
  select coalesce(
    (select (max(r.month) + interval '1 month')::date from salary_records r where r.employee_id = p_emp),
    greatest(first_of_month(e.joining_date), (select s.books_start_month from app_settings s where s.id = 1))
  )
  from employees e where e.id = p_emp
$$;

-- ─────────────────────────────────────────────────────────────
-- The calculation for one employee and month (not saved).
--   earned          = salary × days employed ÷ days in month
--   leave_deduction = salary × unpaid days ÷ divisor (30, or days in month), never more than earned
--   pay_before_upad = earned − leave_deduction + adjustments
--   upad_suggested  = upad ticked "cut from this month's pagar" in this month,
--                     capped at outstanding upad and at pay_before_upad
--   net             = pay_before_upad − upad cut, rounded to ₹1 (only the net is rounded)
-- ─────────────────────────────────────────────────────────────
create or replace function calc_pay(p_emp uuid, p_month date)
returns table (
  monthly_salary numeric, days_in_month int, days_employed int, earned numeric,
  day_rate numeric, day_rate_rule text, unpaid_days numeric, leave_deduction numeric,
  adjustments_total numeric, pay_before_upad numeric, upad_balance numeric, upad_suggested numeric
)
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
declare
  m date := first_of_month(p_month);
  me date := month_end(p_month);
  e employees;
  s app_settings;
  v_from date; v_to date; v_div numeric; v_ticked numeric;
begin
  select * into e from employees where id = p_emp;
  select * into s from app_settings where id = 1;
  monthly_salary := coalesce(salary_on(p_emp, m), 0);
  days_in_month := extract(day from me)::int;
  v_from := greatest(m, e.joining_date);
  v_to := least(me, coalesce(e.left_on, me));
  days_employed := greatest(0, v_to - v_from + 1);
  earned := round(monthly_salary * days_employed / days_in_month, 2);

  if s.day_rate_mode = 'days_in_month' then
    v_div := days_in_month;
    day_rate_rule := '÷ ' || days_in_month || ' (days in month)';
  else
    v_div := s.day_rate_divisor;
    day_rate_rule := '÷ ' || trim_scale(s.day_rate_divisor);
  end if;
  day_rate := round(monthly_salary / v_div, 4);

  select coalesce(sum(case when l.day_part = 'full' then 1 else 0.5 end), 0) into unpaid_days
  from leaves l
  where l.employee_id = p_emp and l.voided_at is null and not l.is_paid
    and l.leave_date between v_from and v_to;
  leave_deduction := least(earned, round(monthly_salary * unpaid_days / v_div, 2));

  select coalesce(sum(a.amount), 0) into adjustments_total
  from salary_adjustments a
  where a.employee_id = p_emp and a.month = m and a.voided_at is null;

  pay_before_upad := earned - leave_deduction + adjustments_total;
  upad_balance := upad_outstanding(p_emp);

  select coalesce(sum(u.amount), 0) into v_ticked
  from upad_entries u
  where u.employee_id = p_emp and u.voided_at is null and u.recover_this_month
    and u.entry_date between m and me;
  upad_suggested := greatest(0, least(v_ticked, upad_balance, pay_before_upad));
  return next;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Month view: every employee who worked in the month, with either the
-- settled snapshot or a live preview.
-- status: settled | open (can settle now) | waiting (an earlier month is open) | future
-- ─────────────────────────────────────────────────────────────
create or replace function month_hisaab(p_month date)
returns table (
  employee_id uuid, name text, is_active boolean, status text, next_month date, record_id uuid,
  monthly_salary numeric, days_in_month int, days_employed int, earned numeric,
  day_rate numeric, day_rate_rule text, unpaid_days numeric, leave_deduction numeric,
  adjustments_total numeric, pay_before_upad numeric, upad_balance numeric, upad_cut numeric,
  net_payable numeric, paid_on date, payment_mode text
)
language sql stable set search_path = public as $$
  with m as (select first_of_month(p_month) as m, month_end(p_month) as me),
  emp as (
    select e.*, next_month_to_settle(e.id) as nxt
    from employees e, m
    where e.joining_date <= m.me and (e.left_on is null or e.left_on >= m.m)
  )
  select
    emp.id, emp.name, emp.is_active,
    case
      when r.id is not null then 'settled'
      when m.m > first_of_month(current_date) then 'future'
      when m.m < emp.nxt then 'before_start'
      when m.m = emp.nxt then 'open'
      else 'waiting'
    end,
    emp.nxt, r.id,
    coalesce(r.monthly_salary, c.monthly_salary),
    coalesce(r.days_in_month::int, c.days_in_month),
    coalesce(r.days_employed::int, c.days_employed),
    coalesce(r.earned, c.earned),
    coalesce(r.day_rate, c.day_rate),
    coalesce(r.day_rate_rule, c.day_rate_rule),
    coalesce(r.unpaid_days, c.unpaid_days),
    coalesce(r.leave_deduction, c.leave_deduction),
    coalesce(r.adjustments_total, c.adjustments_total),
    coalesce(r.earned - r.leave_deduction + r.adjustments_total, c.pay_before_upad),
    coalesce(r.upad_outstanding_after + r.upad_deduction, c.upad_balance),
    coalesce(r.upad_deduction, c.upad_suggested),
    coalesce(r.net_payable, round(greatest(c.pay_before_upad - c.upad_suggested, 0), 0)),
    r.paid_on, r.payment_mode
  from emp
  cross join m
  left join salary_records r on r.employee_id = emp.id and r.month = m.m
  left join lateral calc_pay(emp.id, m.m) c on r.id is null
  where r.id is not null or m.m >= emp.nxt or m.m > first_of_month(current_date)
  order by emp.name
$$;

-- ─────────────────────────────────────────────────────────────
-- Settle one employee's month. Saves the snapshot, the optional +/−
-- adjustment and the upad cut (as a salary_recovery entry), all at once.
-- ─────────────────────────────────────────────────────────────
create or replace function settle_month(
  p_employee_id uuid,
  p_month date,
  p_upad_cut numeric default 0,
  p_adjust_amount numeric default 0,
  p_adjust_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m date := first_of_month(p_month);
  me date := month_end(p_month);
  e employees;
  c record;
  v_cut numeric := round(coalesce(p_upad_cut, 0), 2);
  v_adj numeric := round(coalesce(p_adjust_amount, 0), 2);
  v_id uuid;
begin
  if not is_shop_user() then
    raise exception 'Not allowed.';
  end if;
  select * into e from employees where id = p_employee_id for update;
  if not found then
    raise exception 'Employee not found.';
  end if;
  if exists (select 1 from salary_records where employee_id = e.id and month = m) then
    raise exception 'This month is already settled.';
  end if;
  if m > first_of_month(current_date) then
    raise exception 'This month has not started yet.';
  end if;
  if e.joining_date > me or (e.left_on is not null and e.left_on < m) then
    raise exception '% did not work in this month.', e.name;
  end if;
  if m <> next_month_to_settle(e.id) then
    raise exception 'Settle % first.', to_char(next_month_to_settle(e.id), 'Mon YYYY');
  end if;
  if salary_on(e.id, m) is null then
    raise exception 'No salary is set for this month.';
  end if;
  if v_cut < 0 then
    raise exception 'Upad cut cannot be negative.';
  end if;

  if v_adj <> 0 then
    if length(trim(coalesce(p_adjust_note, ''))) = 0 then
      raise exception 'Write a note for the + / − amount.';
    end if;
    insert into salary_adjustments (employee_id, month, amount, note)
    values (e.id, m, v_adj, trim(p_adjust_note));
  end if;

  select * into c from calc_pay(e.id, m);
  if c.pay_before_upad < 0 then
    raise exception 'The minus amount is more than the pagar.';
  end if;
  if v_cut > c.upad_balance then
    raise exception 'Upad cut is more than the outstanding upad (₹%).', c.upad_balance;
  end if;
  if v_cut > c.pay_before_upad then
    raise exception 'Upad cut is more than this month''s pagar (₹%).', c.pay_before_upad;
  end if;

  insert into salary_records (
    employee_id, month, monthly_salary, days_in_month, days_employed, earned, day_rate, day_rate_rule,
    unpaid_days, leave_deduction, adjustments_total, upad_deduction, upad_outstanding_after, net_payable
  ) values (
    e.id, m, c.monthly_salary, c.days_in_month, c.days_employed, c.earned, c.day_rate, c.day_rate_rule,
    c.unpaid_days, c.leave_deduction, c.adjustments_total, v_cut, c.upad_balance - v_cut,
    round(c.pay_before_upad - v_cut, 0)
  ) returning id into v_id;

  if v_cut > 0 then
    perform set_config('shop.in_settle', 'on', true);
    insert into upad_entries (employee_id, entry_date, kind, amount, note, salary_record_id)
    values (e.id, me, 'salary_recovery', v_cut, 'Cut from pagar ' || to_char(m, 'Mon YYYY'), v_id);
    perform set_config('shop.in_settle', 'off', true);
  end if;
  return v_id;
end $$;

revoke execute on function settle_month(uuid, date, numeric, numeric, text) from public, anon;
grant execute on function settle_month(uuid, date, numeric, numeric, text) to authenticated;
revoke execute on function month_hisaab(date) from public, anon;
grant execute on function month_hisaab(date) to authenticated;
revoke execute on function calc_pay(uuid, date) from public, anon;
grant execute on function calc_pay(uuid, date) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Employees: dates that settled months depend on cannot move.
-- ─────────────────────────────────────────────────────────────
create or replace function guard_employee_dates() returns trigger
language plpgsql as $$
begin
  if new.joining_date <> old.joining_date
     and exists (select 1 from salary_records where employee_id = old.id) then
    raise exception 'A month is already settled, so the joining date cannot change.';
  end if;
  if new.left_on is not null and new.left_on is distinct from old.left_on
     and exists (select 1 from salary_records where employee_id = old.id and month_end(month) > new.left_on) then
    raise exception 'Months after this date are already settled. Pick a later last working day.';
  end if;
  return new;
end $$;
drop trigger if exists employees_dates_guard on employees;
create trigger employees_dates_guard before update on employees
  for each row execute function guard_employee_dates();

-- Mark paid: not before the month starts.
create or replace function guard_paid_date() returns trigger
language plpgsql as $$
begin
  if new.paid_on is not null and new.paid_on < new.month then
    raise exception 'Paid date cannot be before the month starts.';
  end if;
  return new;
end $$;
drop trigger if exists salary_records_paid_date on salary_records;
create trigger salary_records_paid_date before update on salary_records
  for each row execute function guard_paid_date();
