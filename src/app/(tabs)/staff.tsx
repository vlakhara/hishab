import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BigButton, C, Card, ErrorBox, Loading, Row, Screen, T } from '@/components/ui';
import { useEmployees } from '@/lib/api';
import { rupees, showDate } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

export default function Staff() {
  const router = useRouter();
  const { data, isLoading, error } = useEmployees();
  const [showInactive, setShowInactive] = useState(false);
  const list = (data ?? []).filter((e) => e.is_active || showInactive);
  const inactiveCount = (data ?? []).filter((e) => !e.is_active).length;

  return (
    <Screen>
      <BigButton title="+ Add Helper" onPress={() => router.push('/employee/new')} />
      {error ? <ErrorBox message={friendlyError(error)} /> : null}
      {isLoading ? <Loading /> : null}
      {list.map((e) => (
        <Card key={e.id} onPress={() => router.push({ pathname: '/employee/[id]', params: { id: e.id } })}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: T.big, fontWeight: '800', color: e.is_active ? C.ink : C.sub }}>{e.name}</Text>
            {!e.is_active ? <Text style={{ color: C.sub, fontSize: T.small }}>Inactive · left {showDate(e.left_on)}</Text> : null}
          </View>
          <Row label="Salary / month" value={e.current_salary ? rupees(e.current_salary) : '—'} />
          <Row
            label="Advance balance"
            value={rupees(e.upad_outstanding)}
            color={Number(e.upad_outstanding) > 0 ? C.amber : C.ink}
          />
        </Card>
      ))}
      {inactiveCount > 0 ? (
        <Pressable onPress={() => setShowInactive((v) => !v)} style={{ padding: 12, alignItems: 'center' }}>
          <Text style={{ fontSize: T.body, color: C.primary, fontWeight: '700' }}>
            {showInactive ? 'Hide inactive' : `Show inactive (${inactiveCount})`}
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}
