import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { addMonths } from './format';
import type { AppSettings, EmployeeOverview, HomeStats, Leave, MonthRow, SalaryTerm, UpadEntry, YearRow } from './types';

async function must<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

// ── Queries ──────────────────────────────────────────────────
export function useEmployees() {
  return useQuery({
    queryKey: ['employees'],
    queryFn: () =>
      must<EmployeeOverview[]>(
        supabase.from('employee_overview').select('*').order('is_active', { ascending: false }).order('name'),
      ),
  });
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ['employees', id],
    queryFn: () => must<EmployeeOverview>(supabase.from('employee_overview').select('*').eq('id', id).single()),
  });
}

export function useSalaryTerms(employeeId: string) {
  return useQuery({
    queryKey: ['salary_terms', employeeId],
    queryFn: () =>
      must<SalaryTerm[]>(
        supabase
          .from('salary_terms')
          .select('*')
          .eq('employee_id', employeeId)
          .order('effective_month', { ascending: false }),
      ),
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: () => must<AppSettings>(supabase.from('app_settings').select('*').eq('id', 1).single()),
  });
}

// ── Mutations ────────────────────────────────────────────────
function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useAddEmployee() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: {
      name: string;
      phone: string;
      joiningDate: string;
      monthlySalary: number;
      openingUpad: number;
    }) =>
      must<string>(
        supabase.rpc('add_employee', {
          p_name: v.name,
          p_phone: v.phone,
          p_joining_date: v.joiningDate,
          p_monthly_salary: v.monthlySalary,
          p_opening_upad: v.openingUpad,
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateEmployee() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { id: string; name: string; phone: string; joiningDate: string }) =>
      must(
        supabase
          .from('employees')
          .update({ name: v.name.trim(), phone: v.phone.trim() || null, joining_date: v.joiningDate })
          .eq('id', v.id)
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

export function useSetActive() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { id: string; active: boolean; leftOn?: string }) =>
      must(
        supabase
          .from('employees')
          .update(v.active ? { is_active: true, left_on: null } : { is_active: false, left_on: v.leftOn })
          .eq('id', v.id)
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

export function useChangeSalary() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { employeeId: string; fromMonth: string; monthlySalary: number; note: string }) =>
      must(
        supabase
          .from('salary_terms')
          .upsert(
            {
              employee_id: v.employeeId,
              effective_month: v.fromMonth,
              monthly_salary: v.monthlySalary,
              note: v.note.trim() || null,
            },
            { onConflict: 'employee_id,effective_month' },
          )
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateSettings() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: Partial<Pick<AppSettings, 'shop_name' | 'day_rate_mode' | 'books_start_month'>> & { day_rate_divisor?: number }) =>
      must(supabase.from('app_settings').update(v).eq('id', 1).select('id')),
    onSuccess: invalidate,
  });
}

// ── Leaves ───────────────────────────────────────────────────
export function useEmployeeLeaves(employeeId: string, month: string) {
  return useQuery({
    queryKey: ['leaves', employeeId, month],
    queryFn: () =>
      must<Leave[]>(
        supabase
          .from('leaves')
          .select('*')
          .eq('employee_id', employeeId)
          .gte('leave_date', month)
          .lt('leave_date', addMonths(month, 1))
          .order('leave_date', { ascending: false })
          .order('created_at', { ascending: false }),
      ),
  });
}

/** All active (not voided) leaves of all employees in a month — for the dashboard. */
export function useMonthLeaves(month: string) {
  return useQuery({
    queryKey: ['leaves', 'all', month],
    queryFn: () =>
      must<Leave[]>(
        supabase
          .from('leaves')
          .select('*')
          .is('voided_at', null)
          .gte('leave_date', month)
          .lt('leave_date', addMonths(month, 1)),
      ),
  });
}

export function useAddLeave() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { employeeId: string; date: string; dayPart: 'full' | 'half'; isPaid: boolean; reason: string }) =>
      must(
        supabase
          .from('leaves')
          .insert({
            employee_id: v.employeeId,
            leave_date: v.date,
            day_part: v.dayPart,
            is_paid: v.isPaid,
            reason: v.reason.trim() || null,
          })
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

// ── Upad ─────────────────────────────────────────────────────
export function useUpadLedger(employeeId: string) {
  return useQuery({
    queryKey: ['upad', employeeId],
    queryFn: () =>
      must<UpadEntry[]>(
        supabase
          .from('upad_entries')
          .select('*')
          .eq('employee_id', employeeId)
          .order('entry_date', { ascending: true })
          .order('created_at', { ascending: true }),
      ),
  });
}

export function useAddUpad() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: {
      employeeId: string;
      date: string;
      kind: 'given' | 'cash_return';
      amount: number;
      recoverThisMonth: boolean;
      note: string;
    }) =>
      must(
        supabase
          .from('upad_entries')
          .insert({
            employee_id: v.employeeId,
            entry_date: v.date,
            kind: v.kind,
            amount: v.amount,
            recover_this_month: v.kind === 'given' && v.recoverThisMonth,
            note: v.note.trim() || null,
          })
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

// ── Void (never delete) ──────────────────────────────────────
export function useVoidEntry() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { table: 'leaves' | 'upad_entries' | 'salary_adjustments'; id: string; reason: string }) =>
      must(
        supabase
          .from(v.table)
          .update({ voided_at: new Date().toISOString(), void_reason: v.reason.trim() })
          .eq('id', v.id)
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

// ── Monthly hisaab (all maths happens in the database) ───────
export function useMonthHisaab(month: string) {
  return useQuery({
    queryKey: ['hisaab', month],
    queryFn: () => must<MonthRow[]>(supabase.rpc('month_hisaab', { p_month: month })),
  });
}

export function useSettle() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { employeeId: string; month: string; upadCut: number; adjustAmount: number; adjustNote: string }) =>
      must<string>(
        supabase.rpc('settle_month', {
          p_employee_id: v.employeeId,
          p_month: v.month,
          p_upad_cut: v.upadCut,
          p_adjust_amount: v.adjustAmount,
          p_adjust_note: v.adjustNote.trim() || null,
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useMarkPaid() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { recordId: string; paidOn: string; mode: 'cash' | 'upi' | 'bank' }) =>
      must(
        supabase
          .from('salary_records')
          .update({ paid_on: v.paidOn, payment_mode: v.mode })
          .eq('id', v.recordId)
          .select('id'),
      ),
    onSuccess: invalidate,
  });
}

// ── Year (Jan–Dec) + Home numbers ────────────────────────────
export function useYearSummary(year: number) {
  return useQuery({
    queryKey: ['year', year],
    queryFn: () => must<YearRow[]>(supabase.rpc('year_summary', { p_year: year })),
  });
}

export function useCloseYear() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (year: number) => must<number>(supabase.rpc('close_year', { p_year: year })),
    onSuccess: invalidate,
  });
}

export function useHomeStats() {
  return useQuery({
    queryKey: ['home_stats'],
    queryFn: async () => (await must<HomeStats[]>(supabase.rpc('home_stats')))[0],
  });
}
