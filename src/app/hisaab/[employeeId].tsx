import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, Body, C, Card, DateField, ErrorBox, Field, Label, Loading, Row, Screen, T } from '@/components/ui';
import { Toggle } from '@/components/pickers';
import { statusLabel } from '@/components/status';
import { useMarkPaid, useMonthHisaab, useSettle } from '@/lib/api';
import { parseAmount, rupees, showMonth, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import type { MonthRow } from '@/lib/types';

const days = (n: string | number) => {
  const v = Number(n);
  return `${v} day${v === 1 ? '' : 's'}`;
};

export default function MonthPagar() {
  const { employeeId, month } = useLocalSearchParams<{ employeeId: string; month: string }>();
  const q = useMonthHisaab(month);
  if (q.isLoading) return <Loading />;
  const row = q.data?.find((r) => r.employee_id === employeeId);
  if (!row)
    return (
      <Screen>
        <Stack.Screen options={{ title: showMonth(month) }} />
        {q.error ? (
          <ErrorBox message={friendlyError(q.error)} />
        ) : (
          <Card>
            <Body color={C.sub}>
              No salary to show for {showMonth(month)}: the helper was not working then, or this month is before the records start
              month (Settings).
            </Body>
          </Card>
        )}
      </Screen>
    );
  return (
    <Screen>
      <Stack.Screen options={{ title: `${row.name} · ${showMonth(month)}` }} />
      <Breakdown row={row} />
      {row.status === 'open' ? <SettleForm key={row.upad_cut + row.adjustments_total} row={row} month={month} /> : null}
      {row.status === 'settled' && !row.paid_on && row.record_id ? <PayForm row={row} month={month} /> : null}
      {row.status === 'waiting' || row.status === 'future' ? (
        <Card>
          <Body color={C.sub}>{statusLabel(row).text}. The figures above are only a preview.</Body>
        </Card>
      ) : null}
    </Screen>
  );
}

/** The calculation, line by line, exactly as the database worked it out. */
function Breakdown({ row }: { row: MonthRow }) {
  const st = statusLabel(row);
  const partMonth = row.days_employed < row.days_in_month;
  return (
    <Card>
      <Text style={{ fontSize: T.small, color: st.color, fontWeight: '800' }}>{st.text}</Text>
      <Row label="Monthly salary" value={rupees(row.monthly_salary)} />
      {partMonth ? <Row label="Days worked" value={`${row.days_employed} of ${row.days_in_month}`} /> : null}
      {partMonth ? <Row label="Salary for those days" value={rupees(row.earned)} /> : null}
      <Row
        label={`Unpaid leave ${days(row.unpaid_days)} (${row.day_rate_rule})`}
        value={Number(row.leave_deduction) > 0 ? `− ${rupees(row.leave_deduction)}` : '₹0'}
        color={Number(row.leave_deduction) > 0 ? C.red : undefined}
      />
      {Number(row.adjustments_total) !== 0 ? (
        <Row
          label="+ / − adjustment"
          value={`${Number(row.adjustments_total) > 0 ? '+ ' : ''}${rupees(row.adjustments_total)}`}
        />
      ) : null}
      {row.status === 'settled' ? (
        <>
          <Row label="Advance cut" value={Number(row.upad_cut) > 0 ? `− ${rupees(row.upad_cut)}` : '₹0'} color={C.red} />
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 4 }} />
          <Row label="Net salary" value={rupees(row.net_payable)} />
          <Row label="Advance balance after" value={rupees(Number(row.upad_balance) - Number(row.upad_cut))} />
          {row.paid_on ? <Row label="Paid by" value={row.payment_mode?.toUpperCase() ?? ''} color={C.green} /> : null}
        </>
      ) : (
        <>
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 4 }} />
          <Row label="Salary before advance" value={rupees(row.pay_before_upad)} />
          <Row label="Advance balance" value={rupees(row.upad_balance)} />
        </>
      )}
    </Card>
  );
}

function Chip({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderWidth: 2,
        borderColor: on ? C.primary : C.line,
        backgroundColor: on ? '#EAF1FC' : C.card,
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <Text style={{ fontSize: T.small, fontWeight: '700', color: C.ink }}>{title}</Text>
    </Pressable>
  );
}

function SettleForm({ row, month }: { row: MonthRow; month: string }) {
  const router = useRouter();
  const settle = useSettle();
  const suggested = Number(row.upad_cut);
  const balance = Number(row.upad_balance);
  const [cut, setCut] = useState(suggested ? String(suggested) : '0');
  const [sign, setSign] = useState<'plus' | 'minus'>('plus');
  const [adj, setAdj] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const adjAmt = (parseAmount(adj) ?? 0) * (sign === 'minus' ? -1 : 1);
  const before = Number(row.pay_before_upad) + adjAmt;
  const maxCut = Math.max(0, Math.min(balance, before));
  const cutAmt = parseAmount(cut) ?? 0;
  // Preview only: the database does the real calculation when settling.
  const net = Math.round(before - cutAmt);

  function save() {
    if (adjAmt !== 0 && !note.trim()) return setError('Write a note for the + / − amount.');
    if (before < 0) return setError('The minus amount is more than the pagar.');
    if (cutAmt < 0) return setError('Advance cut cannot be negative.');
    if (cutAmt > balance) return setError(`Advance balance is only ${rupees(balance)}.`);
    if (cutAmt > before) return setError(`Advance cut is more than this month’s salary (${rupees(before)}).`);
    setError(null);
    const lines = [
      `${row.name} · ${showMonth(month)}`,
      adjAmt ? `+ / −: ${rupees(adjAmt)} (${note.trim()})` : null,
      `Advance cut: ${rupees(cutAmt)}`,
      `Net salary: ${rupees(net)}`,
      '',
      'After settling, this month cannot be changed.',
    ].filter((l) => l !== null);
    Alert.alert('Settle this month?', lines.join('\n'), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Settle',
        onPress: () =>
          settle.mutate(
            { employeeId: row.employee_id, month, upadCut: cutAmt, adjustAmount: adjAmt, adjustNote: note },
            { onSuccess: () => router.back(), onError: (e) => setError(friendlyError(e)) },
          ),
      },
    ]);
  }

  return (
    <>
      <Card>
        <Label>Other + / − (optional)</Label>
        <Toggle
          label=""
          value={sign}
          onChange={setSign}
          options={[
            { value: 'plus', title: '+ Add', color: C.green },
            { value: 'minus', title: '− Cut', color: C.red },
          ]}
        />
        <Field label="Amount (₹)" value={adj} onChangeText={setAdj} keyboardType="number-pad" placeholder="0" />
        {adj ? <Field label="Note (why?)" value={note} onChangeText={setNote} placeholder="e.g. bonus, broken tool" /> : null}
      </Card>

      {balance > 0 ? (
        <Card>
          <Field
            label="Advance cut from this salary (₹)"
            value={cut}
            onChangeText={setCut}
            keyboardType="number-pad"
            hint={`Advance balance ${rupees(balance)}. Most you can cut: ${rupees(maxCut)}.`}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip title="No cut" on={cutAmt === 0} onPress={() => setCut('0')} />
            {suggested > 0 && suggested <= maxCut ? (
              <Chip title={`Ticked ${rupees(suggested)}`} on={cutAmt === suggested} onPress={() => setCut(String(suggested))} />
            ) : null}
            <Chip title={`Cut all ${rupees(maxCut)}`} on={cutAmt === maxCut} onPress={() => setCut(String(maxCut))} />
          </View>
        </Card>
      ) : null}

      <Card style={{ borderColor: C.primary, borderWidth: 2 }}>
        <Row label="Net salary to give" value={rupees(Math.max(net, 0))} />
      </Card>
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Settle month" onPress={save} loading={settle.isPending} />
    </>
  );
}

function PayForm({ row, month }: { row: MonthRow; month: string }) {
  const pay = useMarkPaid();
  const [date, setDate] = useState(todayISO() < month ? month : todayISO());
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank'>('cash');
  const [error, setError] = useState<string | null>(null);

  function save() {
    Alert.alert('Mark as paid?', `${row.name}: ${rupees(row.net_payable)}\nBy ${mode.toUpperCase()}\n\nThis can be done only once.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark paid',
        onPress: () =>
          pay.mutate(
            { recordId: row.record_id!, paidOn: date, mode },
            { onError: (e) => setError(friendlyError(e)) },
          ),
      },
    ]);
  }

  return (
    <Card>
      <Label>Pay {rupees(row.net_payable)}</Label>
      <DateField label="Paid on" value={date} onChange={setDate} minimumDate={month} maximumDate={todayISO()} />
      <Toggle
        label="How"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'cash', title: 'Cash' },
          { value: 'upi', title: 'UPI' },
          { value: 'bank', title: 'Bank' },
        ]}
      />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Mark paid" onPress={save} loading={pay.isPending} />
    </Card>
  );
}
