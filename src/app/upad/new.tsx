import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, Body, C, DateField, ErrorBox, Field, Screen, T } from '@/components/ui';
import { AmountChips, EmployeePicker } from '@/components/pickers';
import { useAddUpad, useEmployees } from '@/lib/api';
import { parseAmount, rupees, showDate, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

/** kind=given (default): Papa gives upad. kind=cash_return: karigar pays some back in cash. */
export default function NewUpad() {
  const params = useLocalSearchParams<{ employeeId?: string; kind?: string }>();
  const kind: 'given' | 'cash_return' = params.kind === 'cash_return' ? 'cash_return' : 'given';
  const router = useRouter();
  const employees = useEmployees();
  const add = useAddUpad();
  const [employeeId, setEmployeeId] = useState<string | null>(params.employeeId ?? null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [recover, setRecover] = useState(true);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const active = (employees.data ?? []).filter((e) => e.is_active);
  // Only one helper: choose him straight away.
  if (!employeeId && active.length === 1) setEmployeeId(active[0].id);
  const emp = active.find((e) => e.id === employeeId);
  const outstanding = Number(emp?.upad_outstanding ?? 0);

  function save() {
    const amt = parseAmount(amount);
    if (!emp) return setError('Please choose the helper.');
    if (amt == null || amt <= 0) return setError('Please enter the amount.');
    if (kind === 'cash_return' && amt > outstanding) return setError(`Advance balance is only ${rupees(outstanding)}.`);
    setError(null);
    const lines =
      kind === 'given'
        ? `${emp.name} took ${rupees(amt)}\n${showDate(date)}\n${recover ? 'Cut from this month’s salary' : 'Keep balance (not cut this month)'}`
        : `${emp.name} returned ${rupees(amt)} in cash\n${showDate(date)}\nBalance after: ${rupees(outstanding - amt)}`;
    Alert.alert(kind === 'given' ? 'Save advance?' : 'Save cash return?', lines, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Save',
        onPress: () =>
          add.mutate(
            { employeeId: emp.id, date, kind, amount: amt, recoverThisMonth: recover, note },
            { onSuccess: () => router.back(), onError: (e) => setError(friendlyError(e)) },
          ),
      },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: kind === 'given' ? 'Add Advance' : 'Advance returned in cash' }} />
      <EmployeePicker
        employees={active}
        value={employeeId}
        onChange={setEmployeeId}
        loading={employees.isLoading}
        error={employees.error ? friendlyError(employees.error) : null}
        onRetry={() => employees.refetch()}
      />
      {emp ? <Body color={C.sub}>Advance balance now: {rupees(outstanding)}</Body> : null}
      <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="0" />
      <AmountChips amounts={[500, 1000, 2000]} onPick={(n) => setAmount(String(n))} />
      <DateField label="Date" value={date} onChange={setDate} maximumDate={todayISO()} minimumDate={emp?.joining_date} />
      {kind === 'given' ? (
        <Pressable
          onPress={() => setRecover((v) => !v)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            backgroundColor: C.card,
            borderWidth: 2,
            borderColor: recover ? C.primary : C.line,
            borderRadius: 14,
            padding: 16,
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              borderWidth: 2,
              borderColor: C.primary,
              backgroundColor: recover ? C.primary : C.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {recover ? <Text style={{ color: '#fff', fontSize: 20, fontWeight: '900' }}>✓</Text> : null}
          </View>
          <Text style={{ fontSize: T.body, fontWeight: '700', color: C.ink, flex: 1 }}>Cut from this month’s salary</Text>
        </Pressable>
      ) : null}
      <Field label="Note (optional)" value={note} onChangeText={setNote} />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Save" onPress={save} loading={add.isPending} />
    </Screen>
  );
}
