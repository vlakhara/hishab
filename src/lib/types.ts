export type Employee = {
  id: string;
  name: string;
  phone: string | null;
  joining_date: string;
  is_active: boolean;
  left_on: string | null;
  created_at: string;
  updated_at: string;
};

export type EmployeeOverview = Employee & {
  current_salary: string | null;
  upad_outstanding: string;
};

export type SalaryTerm = {
  id: string;
  employee_id: string;
  effective_month: string;
  monthly_salary: string;
  note: string | null;
  created_at: string;
};

export type AppSettings = {
  id: 1;
  shop_name: string;
  day_rate_mode: 'fixed_divisor' | 'days_in_month';
  day_rate_divisor: string;
  books_start_month: string;
  updated_at: string;
};

export type Leave = {
  id: string;
  employee_id: string;
  leave_date: string;
  day_part: 'full' | 'half';
  is_paid: boolean;
  reason: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
};

export type UpadKind = 'given' | 'opening_balance' | 'salary_recovery' | 'cash_return';

export type UpadEntry = {
  id: string;
  employee_id: string;
  entry_date: string;
  kind: UpadKind;
  amount: string;
  recover_this_month: boolean;
  note: string | null;
  salary_record_id: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
};

export type MonthStatus = 'settled' | 'open' | 'waiting' | 'future' | 'before_start';

/** One row of month_hisaab(): the settled snapshot, or a live preview for open months. */
export type MonthRow = {
  employee_id: string;
  name: string;
  is_active: boolean;
  status: MonthStatus;
  next_month: string;
  record_id: string | null;
  monthly_salary: string;
  days_in_month: number;
  days_employed: number;
  earned: string;
  day_rate: string;
  day_rate_rule: string;
  unpaid_days: string;
  leave_deduction: string;
  adjustments_total: string;
  pay_before_upad: string;
  upad_balance: string;
  upad_cut: string;
  net_payable: string;
  paid_on: string | null;
  payment_mode: 'cash' | 'upi' | 'bank' | null;
};

/** One row of year_summary(): the closing snapshot, or totals so far. */
export type YearRow = {
  employee_id: string;
  name: string;
  is_active: boolean;
  closed: boolean;
  months_due: number;
  months_settled: number;
  months_paid: number;
  total_earned: string;
  total_leave_deduction: string;
  total_adjustments: string;
  total_upad_given: string;
  total_upad_recovered_salary: string;
  total_upad_returned_cash: string;
  total_net_payable: string;
  total_paid: string;
  remaining_payable: string;
  upad_outstanding_end: string;
};

export type HomeStats = { pagar_due: string; unpaid_months: number; months_to_settle: number };
