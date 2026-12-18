import { Pressable, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { BigButton, Body, C, Card, ErrorBox, Label, Loading, Screen, T } from '@/components/ui';
import { useEmployees, useHomeStats, useMonthLeaves } from '@/lib/api';
import { firstOfMonth, rupees, showMonth, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <Card style={{ flex: 1, minHeight: 100 }}>
      <Label>{label}</Label>
      <Text style={{ fontSize: 28, fontWeight: '800', color: color ?? C.ink }}>{value}</Text>
    </Card>
  );
}

export default function Home() {
  const router = useRouter();
  const { data, isLoading, error } = useEmployees();
  const active = (data ?? []).filter((e) => e.is_active);
  const totalUpad = active.reduce((sum, e) => sum + Number(e.upad_outstanding), 0);
  const month = firstOfMonth(todayISO());
  const leaves = useMonthLeaves(month);
  const stats = useHomeStats();
  const due = Number(stats.data?.pagar_due ?? 0);
  const toSettle = stats.data?.months_to_settle ?? 0;
  const activeIds = new Set(active.map((e) => e.id));
  const monthLeaves = (leaves.data ?? []).filter((l) => activeIds.has(l.employee_id));
  const leaveDays = monthLeaves.reduce((s, l) => s + (l.day_part === 'full' ? 1 : 0.5), 0);
  const unpaidDays = monthLeaves.filter((l) => !l.is_paid).reduce((s, l) => s + (l.day_part === 'full' ? 1 : 0.5), 0);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <Link href="/settings" style={{ fontSize: T.body, color: C.primary, fontWeight: '700', padding: 6 }}>
          ⚙️ Settings
        </Link>
      </View>
      {error ? <ErrorBox message={friendlyError(error)} /> : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <BigButton title="+ Raja (રજા)" onPress={() => router.push('/leave/new')} />
        </View>
        <View style={{ flex: 1 }}>
          <BigButton title="+ Upad (ઉપાડ)" onPress={() => router.push('/upad/new')} />
        </View>
      </View>
      {isLoading ? (
        <Loading />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat label="Karigar" value={String(active.length)} />
            <Stat label="Upad baaki (ઉપાડ)" value={rupees(totalUpad)} color={totalUpad > 0 ? C.amber : C.ink} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat
              label={`Raja in ${showMonth(month)}`}
              value={unpaidDays ? `${leaveDays} (${unpaidDays} unpaid)` : String(leaveDays)}
            />
            <Pressable style={{ flex: 1 }} onPress={() => router.push('/hisaab')}>
              <Stat
                label={stats.data?.unpaid_months ? `Pagar due (${stats.data.unpaid_months} unpaid)` : 'Pagar due (પગાર)'}
                value={stats.isLoading ? '…' : rupees(due)}
                color={due > 0 ? C.amber : C.green}
              />
            </Pressable>
          </View>
          {toSettle > 0 ? (
            <Card onPress={() => router.push('/hisaab')} style={{ borderColor: C.amber, borderWidth: 2 }}>
              <Body bold color={C.amber}>
                {toSettle} past month{toSettle === 1 ? '' : 's'} not settled yet — open Hisaab
              </Body>
            </Card>
          ) : null}

          <Label>Karigar</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {active.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => router.push({ pathname: '/employee/[id]', params: { id: e.id } })}
                style={({ pressed }) => ({
                  backgroundColor: C.card,
                  borderColor: C.line,
                  borderWidth: 1.5,
                  borderRadius: 30,
                  paddingHorizontal: 20,
                  paddingVertical: 14,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontSize: T.body, fontWeight: '700', color: C.ink }}>{e.name}</Text>
              </Pressable>
            ))}
            {active.length === 0 ? <Body color={C.sub}>No karigar yet. Add one from the Karigar tab.</Body> : null}
          </View>
        </>
      )}
    </Screen>
  );
}
