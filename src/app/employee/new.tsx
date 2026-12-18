import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { BigButton, DateField, ErrorBox, Field, Screen } from '@/components/ui';
import { useAddEmployee } from '@/lib/api';
import { parseAmount, rupees, showDate, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

export default function NewEmployee() {
  const router = useRouter();
  const add = useAddEmployee();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [joining, setJoining] = useState(todayISO());
  const [salary, setSalary] = useState('');
  const [opening, setOpening] = useState('');
  const [error, setError] = useState<string | null>(null);

  function save() {
    const sal = parseAmount(salary);
    const open = parseAmount(opening) ?? 0;
    if (!name.trim()) return setError('Please enter the name.');
    if (sal == null || sal <= 0) return setError('Please enter the monthly pagar.');
    if (open < 0) return setError('Old advance cannot be negative.');
    setError(null);
    Alert.alert(
      'Save helper?',
      `${name.trim()}\nSalary: ${rupees(sal)} / month\nJoined: ${showDate(joining)}${open ? `\nOld advance: ${rupees(open)}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: () =>
            add.mutate(
              { name, phone, joiningDate: joining, monthlySalary: sal, openingUpad: open },
              {
                onSuccess: (id) => router.replace({ pathname: '/employee/[id]', params: { id } }),
                onError: (e) => setError(friendlyError(e)),
              },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
      <Field label="Monthly Salary (₹)" value={salary} onChangeText={setSalary} keyboardType="number-pad" placeholder="15000" />
      <DateField label="Joining date" value={joining} onChange={setJoining} maximumDate={todayISO()} />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field
        label="Old advance from paper book (optional)"
        hint="Advance he has already taken and not yet repaid. Leave empty if none."
        value={opening}
        onChangeText={setOpening}
        keyboardType="number-pad"
        placeholder="0"
      />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Save" onPress={save} loading={add.isPending} />
    </Screen>
  );
}
