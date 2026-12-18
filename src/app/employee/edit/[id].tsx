import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, DateField, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { useEmployee, useUpdateEmployee } from '@/lib/api';
import { todayISO } from '@/lib/format';
import type { EmployeeOverview } from '@/lib/types';
import { friendlyError } from '@/lib/supabase';

export default function EditEmployee() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const emp = useEmployee(id);
  if (emp.isLoading) return <Loading />;
  if (!emp.data) return <ErrorBox message={friendlyError(emp.error)} />;
  return <EditForm initial={emp.data} />;
}

function EditForm({ initial }: { initial: EmployeeOverview }) {
  const id = initial.id;
  const router = useRouter();
  const update = useUpdateEmployee();
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [joining, setJoining] = useState(initial.joining_date);
  const [error, setError] = useState<string | null>(null);

  function save() {
    if (!name.trim()) return setError('Please enter the name.');
    update.mutate(
      { id, name, phone, joiningDate: joining },
      { onSuccess: () => router.back(), onError: (e) => setError(friendlyError(e)) },
    );
  }

  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <DateField label="Joining date" value={joining} onChange={setJoining} maximumDate={todayISO()} />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Save" onPress={save} loading={update.isPending} />
    </Screen>
  );
}
