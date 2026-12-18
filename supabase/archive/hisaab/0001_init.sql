-- Shop Hisaab — initial schema
-- Rules: see REQUIREMENTS.md. Financial history is never deleted:
-- mistakes are voided (with a reason) and settled months are locked.

-- gen_random_uuid() is built into Postgres 13+

-- ─────────────────────────────────────────────────────────────
-- Access: only users listed in app_users (Papa's phone) can use the app.
-- Insert your user id once from the SQL editor after creating the user.
-- ─────────────────────────────────────────────────────────────
create table app_users (
  user_id uuid primary key references auth.users on delete cascade,
  label text not null default 'Papa',
  created_at timestamptz not null default now()
);

create or replace function is_shop_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where user_id = auth.uid());
$$;

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function first_of_month(d date) returns date
language sql immutable as $$ select date_trunc('month', d)::date $$;

-- ─────────────────────────────────────────────────────────────
-- Settings (single row)
-- day_rate_mode: 'fixed_divisor' → salary ÷ day_rate_divisor (default 30)
--                'days_in_month' → salary ÷ days in that month
-- ─────────────────────────────────────────────────────────────
create table app_settings (
  id smallint primary key default 1 check (id = 1),
  shop_name text not null default 'My Shop',
  day_rate_mode text not null default 'fixed_divisor'
    check (day_rate_mode in ('fixed_divisor', 'days_in_month')),
  day_rate_divisor numeric(5,2) not null default 30
    check (day_rate_divisor between 1 and 31),
  updated_at timestamptz not null default now()
);
insert into app_settings (id) values (1);
create trigger app_settings_touch before update on app_settings
  for each row execute function touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Employees (never deleted; deactivated with a leaving date)
-- ─────────────────────────────────────────────────────────────
create table employees (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  phone text,
  joining_date date not null,
  is_active boolean not null default true,
  left_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (left_on is null or left_on >= joining_date),
  check (is_active = (left_on is null))
);
create trigger employees_touch before update on employees
  for each row execute function touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Salary terms, versioned. A raise = a new row from the 1st of a month.
-- ─────────────────────────────────────────────────────────────
create table salary_terms (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete restrict,
  effective_month date not null check (effective_month = first_of_month(effective_month)),
  monthly_salary numeric(12,2) not null check (monthly_salary >= 0),
  note text,
  created_at timestamptz not null default now(),
  unique (employee_id, effective_month)
);

-- ─────────────────────────────────────────────────────────────
-- Leaves (manual paid/unpaid; voided, never deleted)
-- ─────────────────────────────────────────────────────────────
create table leaves (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete restrict,
  leave_date date not null,
  day_part text not null check (day_part in ('full', 'half')),
  is_paid boolean not null,
  reason text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now()
);
create unique index leaves_one_active_per_day
  on leaves (employee_id, leave_date) where voided_at is null;
create index leaves_emp_date on leaves (employee_id, leave_date);

-- ─────────────────────────────────────────────────────────────
-- Salary records: one row per employee per SETTLED month.
-- Every figure is a snapshot, so later salary/setting changes never alter it.
-- ─────────────────────────────────────────────────────────────
create table salary_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete restrict,
  month date not null check (month = first_of_month(month)),
  monthly_salary numeric(12,2) not null,
  days_in_month smallint not null,
  days_employed smallint not null,
  earned numeric(12,2) not null,
  day_rate numeric(12,4) not null,
  day_rate_rule text not null,
  unpaid_days numeric(5,1) not null,
  leave_deduction numeric(12,2) not null,
  adjustments_total numeric(12,2) not null,
  upad_deduction numeric(12,2) not null check (upad_deduction >= 0),
  upad_outstanding_after numeric(12,2) not null,
  net_payable numeric(12,2) not null check (net_payable >= 0),
  settled_at timestamptz not null default now(),
  paid_on date,
  payment_mode text check (payment_mode in ('cash', 'upi', 'bank')),
  created_at timestamptz not null default now(),
  unique (employee_id, month),
  check ((paid_on is null) = (payment_mode is null))
);

-- ─────────────────────────────────────────────────────────────
-- Upad ledger. Outstanding = given + opening_balance − salary_recovery − cash_return
-- ─────────────────────────────────────────────────────────────
create table upad_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete restrict,
  entry_date date not null,
  kind text not null
    check (kind in ('given', 'opening_balance', 'salary_recovery', 'cash_return')),
  amount numeric(12,2) not null check (amount > 0),
  recover_this_month boolean not null default false,
  note text,
  salary_record_id uuid references salary_records on delete restrict,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  check ((kind = 'salary_recovery') = (salary_record_id is not null)),
  check (not recover_this_month or kind in ('given', 'opening_balance'))
);
create unique index upad_one_opening_balance
  on upad_entries (employee_id) where kind = 'opening_balance' and voided_at is null;
create index upad_emp_date on upad_entries (employee_id, entry_date);

-- ─────────────────────────────────────────────────────────────
-- Other adjustments: one free +/− amount with a note, per month
-- ─────────────────────────────────────────────────────────────
create table salary_adjustments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete restrict,
  month date not null check (month = first_of_month(month)),
  amount numeric(12,2) not null check (amount <> 0),
  note text not null check (length(trim(note)) > 0),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- Year closings (Jan–Dec), one snapshot per employee per year
-- ─────────────────────────────────────────────────────────────
create table year_closings (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete restrict,
  year smallint not null check (year between 2000 and 2200),
  total_earned numeric(12,2) not null,
  total_leave_deduction numeric(12,2) not null,
  total_adjustments numeric(12,2) not null,
  total_upad_given numeric(12,2) not null,
  total_upad_recovered_salary numeric(12,2) not null,
  total_upad_returned_cash numeric(12,2) not null,
  total_net_payable numeric(12,2) not null,
  total_paid numeric(12,2) not null,
  remaining_payable numeric(12,2) not null,
  upad_outstanding_carried numeric(12,2) not null,
  closed_at timestamptz not null default now(),
  unique (employee_id, year)
);

-- ═════════════════════════════════════════════════════════════
-- Integrity triggers
-- ═════════════════════════════════════════════════════════════

create or replace function month_is_settled(p_emp uuid, p_date date) returns boolean
language sql stable as $$
  select exists (
    select 1 from salary_records
    where employee_id = p_emp and month = first_of_month(p_date)
  ) or exists (
    select 1 from year_closings
    where employee_id = p_emp and year = extract(year from p_date)
  );
$$;

create or replace function upad_outstanding(p_emp uuid) returns numeric
language sql stable as $$
  select coalesce(sum(case when kind in ('given', 'opening_balance') then amount else -amount end), 0)
  from upad_entries where employee_id = p_emp and voided_at is null;
$$;

-- Salary terms: cannot add/change/remove a term that would affect a settled month.
create or replace function guard_salary_terms() returns trigger
language plpgsql as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and exists (
    select 1 from salary_records where employee_id = old.employee_id and month >= old.effective_month
  ) then
    raise exception 'This salary is already used in a settled month and cannot be changed.';
  end if;
  if tg_op in ('INSERT', 'UPDATE') and exists (
    select 1 from salary_records where employee_id = new.employee_id and month >= new.effective_month
  ) then
    raise exception 'That month is already settled. Choose a later month for the new salary.';
  end if;
  return coalesce(new, old);
end $$;
create trigger salary_terms_guard before insert or update or delete on salary_terms
  for each row execute function guard_salary_terms();

-- Leaves: inside employment, not in a settled month; only voiding allowed after insert.
create or replace function guard_leaves() returns trigger
language plpgsql as $$
declare e employees;
begin
  if tg_op = 'DELETE' then
    raise exception 'Leaves cannot be deleted. Void the entry instead.';
  end if;
  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'This leave is already voided.';
    end if;
    if new.voided_at is null
       or (new.employee_id, new.leave_date, new.day_part, new.is_paid, coalesce(new.reason, ''))
          is distinct from (old.employee_id, old.leave_date, old.day_part, old.is_paid, coalesce(old.reason, '')) then
      raise exception 'Leaves cannot be edited. Void it and add a new one.';
    end if;
  end if;
  select * into e from employees where id = new.employee_id;
  if tg_op = 'INSERT' and (new.leave_date < e.joining_date or (e.left_on is not null and new.leave_date > e.left_on)) then
    raise exception 'Leave date is outside this employee''s working period.';
  end if;
  if month_is_settled(new.employee_id, new.leave_date) then
    raise exception 'That month is already settled. Add an adjustment in the next month instead.';
  end if;
  return new;
end $$;
create trigger leaves_guard before insert or update or delete on leaves
  for each row execute function guard_leaves();

-- Upad: no deletes, no edits except voiding; balance can never go below zero.
create or replace function guard_upad() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Upad entries cannot be deleted. Void the entry instead.';
  end if;
  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'This entry is already voided.';
    end if;
    if new.voided_at is null
       or (new.employee_id, new.entry_date, new.kind, new.amount, new.recover_this_month,
           coalesce(new.note, ''), new.salary_record_id)
          is distinct from (old.employee_id, old.entry_date, old.kind, old.amount, old.recover_this_month,
           coalesce(old.note, ''), old.salary_record_id) then
      raise exception 'Upad entries cannot be edited. Void it and add a new one.';
    end if;
    if old.kind = 'salary_recovery' then
      raise exception 'A salary recovery belongs to a settled month and cannot be voided.';
    end if;
    if month_is_settled(old.employee_id, old.entry_date) then
      raise exception 'That month is already settled. Add a correction in the next month instead.';
    end if;
    -- voiding a 'given'/'opening' must not push the balance below zero
    if old.kind in ('given', 'opening_balance') and upad_outstanding(old.employee_id) - old.amount < 0 then
      raise exception 'Cannot void: part of this upad has already been recovered.';
    end if;
    return new;
  end if;
  -- INSERT
  if new.kind = 'salary_recovery' and coalesce(current_setting('shop.in_settle', true), '') <> 'on' then
    raise exception 'Salary recoveries are added only when a month is settled.';
  end if;
  if new.kind <> 'salary_recovery' and month_is_settled(new.employee_id, new.entry_date) then
    raise exception 'That month is already settled. Use a date in an open month.';
  end if;
  if new.kind in ('salary_recovery', 'cash_return')
     and upad_outstanding(new.employee_id) - new.amount < 0 then
    raise exception 'Amount is more than the outstanding upad.';
  end if;
  return new;
end $$;
create trigger upad_guard before insert or update or delete on upad_entries
  for each row execute function guard_upad();

-- Adjustments: not in a settled month; only voiding allowed.
create or replace function guard_adjustments() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Adjustments cannot be deleted. Void the entry instead.';
  end if;
  if tg_op = 'UPDATE' and (old.voided_at is not null or new.voided_at is null
     or (new.employee_id, new.month, new.amount, new.note)
        is distinct from (old.employee_id, old.month, old.amount, old.note)) then
    raise exception 'Adjustments cannot be edited. Void it and add a new one.';
  end if;
  if month_is_settled(new.employee_id, new.month) then
    raise exception 'That month is already settled. Add the adjustment to the next month.';
  end if;
  return new;
end $$;
create trigger adjustments_guard before insert or update or delete on salary_adjustments
  for each row execute function guard_adjustments();

-- Salary records: written only by the settle function (stage 3).
-- Afterwards the only change allowed is marking it paid, once.
create or replace function guard_salary_records() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Settled salary records cannot be deleted.';
  end if;
  if tg_op = 'UPDATE' then
    if old.paid_on is not null then
      raise exception 'This salary is already marked paid.';
    end if;
    if new.paid_on is null
       or (to_jsonb(new) - 'paid_on' - 'payment_mode') <> (to_jsonb(old) - 'paid_on' - 'payment_mode') then
      raise exception 'A settled salary can only be marked paid.';
    end if;
  end if;
  return new;
end $$;
create trigger salary_records_guard before update or delete on salary_records
  for each row execute function guard_salary_records();

-- Year closings are permanent.
create or replace function block_change() returns trigger
language plpgsql as $$
begin
  raise exception 'Closed years cannot be changed.';
end $$;
create trigger year_closings_lock before update or delete on year_closings
  for each row execute function block_change();

-- Employees: never deleted.
create or replace function block_employee_delete() returns trigger
language plpgsql as $$
begin
  raise exception 'Employees cannot be deleted. Mark them inactive instead.';
end $$;
create trigger employees_no_delete before delete on employees
  for each row execute function block_employee_delete();

-- ═════════════════════════════════════════════════════════════
-- Row Level Security + grants
-- ═════════════════════════════════════════════════════════════
revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;
revoke insert, update on salary_records, year_closings from authenticated; -- RPC only
grant update (paid_on, payment_mode) on salary_records to authenticated;
revoke all on app_users from authenticated;

do $$
declare t text;
begin
  foreach t in array array['app_settings','employees','salary_terms','leaves','upad_entries',
                           'salary_adjustments','salary_records','year_closings','app_users'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
  foreach t in array array['app_settings','employees','salary_terms','leaves','upad_entries',
                           'salary_adjustments','salary_records','year_closings'] loop
    execute format('create policy shop_select on %I for select to authenticated using (is_shop_user())', t);
    execute format('create policy shop_insert on %I for insert to authenticated with check (is_shop_user())', t);
    execute format('create policy shop_update on %I for update to authenticated using (is_shop_user()) with check (is_shop_user())', t);
  end loop;
end $$;

-- Convenience view for lists: current salary + outstanding upad per employee
create view employee_overview with (security_invoker = true) as
select
  e.*,
  (select st.monthly_salary from salary_terms st
    where st.employee_id = e.id and st.effective_month <= first_of_month(current_date)
    order by st.effective_month desc limit 1) as current_salary,
  upad_outstanding(e.id) as upad_outstanding
from employees e;
revoke all on employee_overview from anon;
grant select on employee_overview to authenticated;

-- ═════════════════════════════════════════════════════════════
-- RPC: add an employee with first salary and optional old upad, in one step
-- ═════════════════════════════════════════════════════════════
create or replace function add_employee(
  p_name text,
  p_phone text,
  p_joining_date date,
  p_monthly_salary numeric,
  p_opening_upad numeric default 0,
  p_opening_upad_date date default current_date
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  insert into employees (name, phone, joining_date)
  values (trim(p_name), nullif(trim(coalesce(p_phone, '')), ''), p_joining_date)
  returning id into v_id;

  insert into salary_terms (employee_id, effective_month, monthly_salary, note)
  values (v_id, first_of_month(p_joining_date), p_monthly_salary, 'Starting salary');

  if coalesce(p_opening_upad, 0) > 0 then
    insert into upad_entries (employee_id, entry_date, kind, amount, note)
    values (v_id, greatest(p_opening_upad_date, p_joining_date), 'opening_balance', p_opening_upad,
            'Old balance from the paper book');
  end if;
  return v_id;
end $$;

revoke execute on function add_employee from public, anon;
grant execute on function add_employee to authenticated;
