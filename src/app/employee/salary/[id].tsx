import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, Body, C, Card, ErrorBox, Field, Loading, MonthStepper, Screen } from '@/components/ui';
import { useChangeSalary, useEmployee } from '@/lib/api';
import { addMonths, firstOfMonth, parseAmount, rupees, showMonth, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

export default function ChangeSalary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const emp = useEmployee(id);
  const change = useChangeSalary();
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState(addMonths(firstOfMonth(todayISO()), 1));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (emp.isLoading || !emp.data) return <Loading />;
  const e = emp.data;

  function save() {
    const sal = parseAmount(amount);
    if (sal == null || sal <= 0) return setError('Please enter the new monthly pagar.');
    if (from < firstOfMonth(e.joining_date)) return setError('That month is before the joining date.');
    setError(null);
    Alert.alert(
      'Change salary?',
      `${e.name}: ${e.current_salary ? rupees(e.current_salary) : '—'} → ${rupees(sal)}\nFrom ${showMonth(from)} onwards.\n\nEarlier months stay as they are.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: () =>
            change.mutate(
              { employeeId: id, fromMonth: from, monthlySalary: sal, note },
              { onSuccess: () => router.back(), onError: (err) => setError(friendlyError(err)) },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <Card>
        <Body>
          Current salary: <Body bold>{e.current_salary ? rupees(e.current_salary) : '—'}</Body>
        </Body>
      </Card>
      <Field label="New monthly Salary (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" />
      <MonthStepper label="From month" value={from} onChange={setFrom} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Diwali raise" />
      <Body color={C.sub}>The new salary applies from the 1st of the chosen month. Settled months never change.</Body>
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Save" onPress={save} loading={change.isPending} />
    </Screen>
  );
}
