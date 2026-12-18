import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, C, Card, DateField, ErrorBox, Label, Loading, Row, Screen, T } from '@/components/ui';
import { useEmployee, useSalaryTerms, useSetActive } from '@/lib/api';
import { addMonths, firstOfMonth, rupees, showDate, showMonth, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import { LeaveHistory, UpadLedger } from '@/components/history';

export default function EmployeeProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const emp = useEmployee(id);
  const terms = useSalaryTerms(id);
  const setActive = useSetActive();
  const [leaving, setLeaving] = useState(false);
  const [leftOn, setLeftOn] = useState(todayISO());
  const [error, setError] = useState<string | null>(null);

  if (emp.isLoading) return <Loading />;
  if (emp.error || !emp.data) return <ErrorBox message={friendlyError(emp.error)} />;
  const e = emp.data;
  const upad = Number(e.upad_outstanding);

  function deactivate() {
    Alert.alert(
      `Mark ${e.name} inactive?`,
      `Last working day: ${showDate(leftOn)}.${upad > 0 ? `\n\n⚠️ Advance still due: ${rupees(upad)}` : ''}\n\nAll records are kept.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark inactive',
          style: 'destructive',
          onPress: () =>
            setActive.mutate(
              { id: e.id, active: false, leftOn },
              { onSuccess: () => setLeaving(false), onError: (err) => setError(friendlyError(err)) },
            ),
        },
      ],
    );
  }

  function reactivate() {
    Alert.alert(`Make ${e.name} active again?`, '', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Make active',
        onPress: () => setActive.mutate({ id: e.id, active: true }, { onError: (err) => setError(friendlyError(err)) }),
      },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: e.name }} />
      <Card>
        <Text style={{ fontSize: T.title, fontWeight: '800', color: C.ink }}>{e.name}</Text>
        {!e.is_active ? <Text style={{ color: C.red, fontSize: T.body }}>Inactive · left {showDate(e.left_on)}</Text> : null}
        <Row label="Salary / month" value={e.current_salary ? rupees(e.current_salary) : '—'} />
        <Row label="Advance balance" value={rupees(upad)} color={upad > 0 ? C.amber : C.ink} />
        <Row label="Joined" value={showDate(e.joining_date)} />
        <Row label="Phone" value={e.phone ?? '—'} />
      </Card>

      {e.is_active ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <BigButton
                title="+ Leave"
                onPress={() => router.push({ pathname: '/leave/new', params: { employeeId: e.id } })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <BigButton
                title="+ Advance"
                onPress={() => router.push({ pathname: '/upad/new', params: { employeeId: e.id } })}
              />
            </View>
          </View>
          {upad > 0 ? (
            <BigButton
              title="Advance returned in cash"
              kind="plain"
              onPress={() =>
                router.push({ pathname: '/upad/new', params: { employeeId: e.id, kind: 'cash_return' } })
              }
            />
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[-1, 0].map((d) => {
          const m = addMonths(firstOfMonth(todayISO()), d);
          return (
            <View key={d} style={{ flex: 1 }}>
              <BigButton
                title={`Salary ${showMonth(m)}`}
                kind="plain"
                onPress={() => router.push({ pathname: '/hisaab/[employeeId]', params: { employeeId: e.id, month: m } })}
              />
            </View>
          );
        })}
      </View>

      <LeaveHistory employeeId={e.id} />
      <UpadLedger employeeId={e.id} />
      <Text style={{ fontSize: 14, color: C.sub }}>Tap an entry to cancel it (it stays in history).</Text>

      <Card>
        <Label>Salary history</Label>
        {(terms.data ?? []).map((t) => (
          <Row key={t.id} label={`From ${showMonth(t.effective_month)}`} value={rupees(t.monthly_salary)} />
        ))}
      </Card>

      {error ? <ErrorBox message={error} /> : null}

      <BigButton
        title="Change Salary"
        kind="plain"
        onPress={() => router.push({ pathname: '/employee/salary/[id]', params: { id: e.id } })}
      />
      <BigButton
        title="Edit details"
        kind="plain"
        onPress={() => router.push({ pathname: '/employee/edit/[id]', params: { id: e.id } })}
      />

      {e.is_active ? (
        leaving ? (
          <Card>
            <DateField label="Last working day" value={leftOn} onChange={setLeftOn} minimumDate={e.joining_date} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <BigButton title="Cancel" kind="plain" onPress={() => setLeaving(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <BigButton title="Confirm" kind="danger" onPress={deactivate} loading={setActive.isPending} />
              </View>
            </View>
          </Card>
        ) : (
          <BigButton title="Mark inactive" kind="danger" onPress={() => setLeaving(true)} />
        )
      ) : (
        <BigButton title="Make active again" kind="plain" onPress={reactivate} loading={setActive.isPending} />
      )}
    </Screen>
  );
}
