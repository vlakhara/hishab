import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, C, DateField, ErrorBox, Field, Screen } from '@/components/ui';
import { EmployeePicker, Toggle } from '@/components/pickers';
import { useAddLeave, useEmployees } from '@/lib/api';
import { showDate, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

export default function NewLeave() {
  const params = useLocalSearchParams<{ employeeId?: string }>();
  const router = useRouter();
  const employees = useEmployees();
  const add = useAddLeave();
  const [employeeId, setEmployeeId] = useState<string | null>(params.employeeId ?? null);
  const [date, setDate] = useState(todayISO());
  const [dayPart, setDayPart] = useState<'full' | 'half'>('full');
  const [paid, setPaid] = useState<'unpaid' | 'paid'>('unpaid');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const active = (employees.data ?? []).filter((e) => e.is_active);
  // Only one helper: choose him straight away.
  if (!employeeId && active.length === 1) setEmployeeId(active[0].id);
  const emp = active.find((e) => e.id === employeeId);

  function save() {
    if (!emp) return setError('Please choose the helper.');
    if (date < emp.joining_date) return setError(`${emp.name} joined on ${showDate(emp.joining_date)}.`);
    setError(null);
    Alert.alert(
      'Save leave?',
      `${emp.name}\n${showDate(date)} · ${dayPart === 'full' ? 'Full day' : 'Half day'} · ${paid === 'paid' ? 'Paid' : 'Unpaid'}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: () =>
            add.mutate(
              { employeeId: emp.id, date, dayPart, isPaid: paid === 'paid', reason },
              { onSuccess: () => router.back(), onError: (e) => setError(friendlyError(e)) },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <EmployeePicker
        employees={active}
        value={employeeId}
        onChange={setEmployeeId}
        loading={employees.isLoading}
        error={employees.error ? friendlyError(employees.error) : null}
        onRetry={() => employees.refetch()}
      />
      <DateField label="Date" value={date} onChange={setDate} maximumDate={todayISO()} minimumDate={emp?.joining_date} />
      <Toggle
        label="Day"
        value={dayPart}
        onChange={setDayPart}
        options={[
          { value: 'full', title: 'Full day' },
          { value: 'half', title: 'Half day' },
        ]}
      />
      <Toggle
        label="Salary"
        value={paid}
        onChange={setPaid}
        options={[
          { value: 'unpaid', title: 'Unpaid (cut)', color: C.red },
          { value: 'paid', title: 'Paid (no cut)', color: C.green },
        ]}
      />
      <Field label="Reason (optional)" value={reason} onChangeText={setReason} placeholder="e.g. sick, wedding" />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Save Leave" onPress={save} loading={add.isPending} />
    </Screen>
  );
}
