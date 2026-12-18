import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, C, DateField, ErrorBox, Field, Loading, Screen } from '@/components/ui';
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

  if (employees.isLoading) return <Loading />;
  const active = (employees.data ?? []).filter((e) => e.is_active);
  const emp = active.find((e) => e.id === employeeId);

  function save() {
    if (!emp) return setError('Please choose the karigar.');
    if (date < emp.joining_date) return setError(`${emp.name} joined on ${showDate(emp.joining_date)}.`);
    setError(null);
    Alert.alert(
      'Save raja?',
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
      <EmployeePicker employees={active} value={employeeId} onChange={setEmployeeId} />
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
        label="Pagar"
        value={paid}
        onChange={setPaid}
        options={[
          { value: 'unpaid', title: 'Unpaid (cut)', color: C.red },
          { value: 'paid', title: 'Paid (no cut)', color: C.green },
        ]}
      />
      <Field label="Reason (optional)" value={reason} onChangeText={setReason} placeholder="e.g. sick, wedding" />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Save Raja" onPress={save} loading={add.isPending} />
    </Screen>
  );
}
