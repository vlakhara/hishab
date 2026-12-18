import { useState } from 'react';
import { Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Body, C, Card, ErrorBox, H, Loading, MonthStepper, Row, Screen, T } from '@/components/ui';
import { statusLabel } from '@/components/status';
import { useMonthHisaab } from '@/lib/api';
import { addMonths, firstOfMonth, rupees, showMonth, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

export default function Hisaab() {
  const router = useRouter();
  // Pagar is usually given in the first days of the next month, so until the 10th open last month.
  const [month, setMonth] = useState(() => {
    const thisMonth = firstOfMonth(todayISO());
    return new Date().getDate() <= 10 ? addMonths(thisMonth, -1) : thisMonth;
  });
  const q = useMonthHisaab(month);
  const rows = q.data ?? [];

  const settled = rows.filter((r) => r.status === 'settled');
  const total = rows.reduce((s, r) => s + Number(r.net_payable), 0);
  const due = settled.filter((r) => !r.paid_on).reduce((s, r) => s + Number(r.net_payable), 0);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <H>Monthly Salary</H>
        <Link href="/year" style={{ fontSize: T.body, color: C.primary, fontWeight: '700', padding: 6 }}>
          📅 Year
        </Link>
      </View>
      <MonthStepper value={month} onChange={setMonth} />
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorBox message={friendlyError(q.error)} /> : null}

      {rows.length > 0 ? (
        <Card>
          <Row label={settled.length === rows.length ? 'Total salary' : 'Total salary (so far)'} value={rupees(total)} />
          <Row label="Settled" value={`${settled.length} of ${rows.length}`} />
          <Row label="Settled, still to pay" value={rupees(due)} color={due > 0 ? C.amber : C.green} />
        </Card>
      ) : null}

      {!q.isLoading && !q.error && rows.length === 0 ? (
        <Card>
          <Body color={C.sub}>No helpers to settle in {showMonth(month)}.</Body>
        </Card>
      ) : null}

      {rows.map((r) => {
        const st = statusLabel(r);
        return (
          <Card
            key={r.employee_id}
            onPress={() => router.push({ pathname: '/hisaab/[employeeId]', params: { employeeId: r.employee_id, month } })}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: T.big, fontWeight: '700', color: C.ink, flexShrink: 1 }}>{r.name}</Text>
              <Text style={{ fontSize: T.big, fontWeight: '800', color: C.ink }}>{rupees(r.net_payable)}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ fontSize: T.small, color: st.color, fontWeight: '700', flexShrink: 1 }}>{st.text}</Text>
              {Number(r.upad_cut) > 0 ? (
                <Text style={{ fontSize: T.small, color: C.sub }}>advance cut {rupees(r.upad_cut)}</Text>
              ) : null}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
