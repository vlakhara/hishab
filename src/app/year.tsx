import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { BigButton, Body, C, Card, ErrorBox, Loading, Row, Screen, T } from '@/components/ui';
import { useCloseYear, useYearSummary } from '@/lib/api';
import { rupees } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import type { YearRow } from '@/lib/types';

const sum = (rows: YearRow[], k: keyof YearRow) => rows.reduce((s, r) => s + Number(r[k]), 0);

function YearStepper({ value, onChange }: { value: number; onChange: (y: number) => void }) {
  const btn = (label: string, d: number) => (
    <Pressable onPress={() => onChange(value + d)} hitSlop={12} style={{ width: 52, height: 50, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 34, color: C.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: C.card,
        borderWidth: 1.5,
        borderColor: C.line,
        borderRadius: 12,
        minHeight: 58,
      }}
    >
      {btn('‹', -1)}
      <Text style={{ fontSize: T.big, fontWeight: '700', color: C.ink }}>Jan–Dec {value}</Text>
      {btn('›', 1)}
    </View>
  );
}

export default function YearHisaab() {
  const [year, setYear] = useState(new Date().getFullYear());
  const q = useYearSummary(year);
  const close = useCloseYear();
  const [error, setError] = useState<string | null>(null);
  const rows = q.data ?? [];
  const closed = rows.length > 0 && rows.every((r) => r.closed);
  const notSettled = rows.filter((r) => r.months_settled < r.months_due);

  function confirmClose() {
    Alert.alert(
      `Close year ${year}?`,
      `This saves the year's totals for ${rows.length} helper${rows.length === 1 ? '' : 's'} for good.\n\nAfter closing, nothing dated in ${year} can be added or changed. Unpaid months can still be marked paid.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close year',
          style: 'destructive',
          onPress: () => close.mutate(year, { onError: (e) => setError(friendlyError(e)) }),
        },
      ],
    );
  }

  return (
    <Screen>
      <YearStepper value={year} onChange={(y) => (setError(null), setYear(y))} />
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorBox message={friendlyError(q.error)} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? (
        <Card>
          <Body color={C.sub}>No records in the app for {year}.</Body>
        </Card>
      ) : null}

      {rows.length > 0 ? (
        <Card style={closed ? { borderColor: C.green, borderWidth: 2 } : undefined}>
          <Text style={{ fontSize: T.small, fontWeight: '800', color: closed ? C.green : C.sub }}>
            {closed ? `✓ Year ${year} closed` : `Year ${year} · totals so far`}
          </Text>
          <Row label="Net salary" value={rupees(sum(rows, 'total_net_payable'))} />
          <Row label="Paid" value={rupees(sum(rows, 'total_paid'))} color={C.green} />
          <Row
            label="Still to pay"
            value={rupees(sum(rows, 'remaining_payable'))}
            color={sum(rows, 'remaining_payable') > 0 ? C.amber : undefined}
          />
          <Row label="Advance given" value={rupees(sum(rows, 'total_upad_given'))} />
          <Row label="Advance cut from salary" value={rupees(sum(rows, 'total_upad_recovered_salary'))} />
          <Row label="Advance balance at year end" value={rupees(sum(rows, 'upad_outstanding_end'))} />
        </Card>
      ) : null}

      {rows.map((r) => (
        <Card key={r.employee_id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <Text style={{ fontSize: T.big, fontWeight: '700', color: C.ink, flexShrink: 1 }}>{r.name}</Text>
            <Text style={{ fontSize: T.small, fontWeight: '700', color: r.months_settled < r.months_due ? C.amber : C.green }}>
              {r.months_settled} of {r.months_due} months settled
            </Text>
          </View>
          <Row label="Salary earned" value={rupees(r.total_earned)} />
          {Number(r.total_leave_deduction) > 0 ? <Row label="Unpaid leave cut" value={`− ${rupees(r.total_leave_deduction)}`} /> : null}
          {Number(r.total_adjustments) !== 0 ? <Row label="+ / − total" value={rupees(r.total_adjustments)} /> : null}
          {Number(r.total_upad_recovered_salary) > 0 ? (
            <Row label="Advance cut from salary" value={`− ${rupees(r.total_upad_recovered_salary)}`} />
          ) : null}
          <Row label="Net salary" value={rupees(r.total_net_payable)} />
          <Row
            label="Paid / still to pay"
            value={`${rupees(r.total_paid)} / ${rupees(r.remaining_payable)}`}
            color={Number(r.remaining_payable) > 0 ? C.amber : C.green}
          />
          <Row
            label={`Advance: given ${rupees(r.total_upad_given)}${Number(r.total_upad_returned_cash) > 0 ? `, returned ${rupees(r.total_upad_returned_cash)}` : ''}`}
            value={`balance ${rupees(r.upad_outstanding_end)}`}
          />
        </Card>
      ))}

      {rows.length > 0 && !closed ? (
        notSettled.length > 0 ? (
          <Card>
            <Body color={C.sub}>
              To close {year}, first settle: {notSettled.map((r) => `${r.name} (${r.months_due - r.months_settled})`).join(', ')}.
            </Body>
          </Card>
        ) : (
          <BigButton title={`Close year ${year}`} kind="danger" onPress={confirmClose} loading={close.isPending} />
        )
      ) : null}
      {error ? <ErrorBox message={error} /> : null}
    </Screen>
  );
}
