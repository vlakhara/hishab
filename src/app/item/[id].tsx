import { Alert, Text } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BigButton, Body, C, Card, ErrorBox, Label, Loading, Row, Screen, T } from '@/components/ui';
import { useItemCosts, useItems, useRateHistory, useSetItemActive } from '@/lib/api';
import { rupees, showDate } from '@/lib/format';
import { itemSub, UNIT_SHORT } from '@/lib/items';
import { useRole } from '@/lib/role';
import { friendlyError } from '@/lib/supabase';
import type { RateChange } from '@/lib/types';

const FIELD: Record<RateChange['field'], string> = {
  sell_rate: 'Selling rate',
  coil_rate: 'Coil price',
  mrp: 'MRP',
  buy_rate: 'Buying rate',
  coil_buy_rate: 'Coil buying price',
};

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { role } = useRole();
  const items = useItems();
  const costs = useItemCosts();
  const history = useRateHistory(id);
  const setActive = useSetItemActive();

  const item = items.data?.find((i) => i.id === id);
  if (items.isLoading) return <Loading />;
  if (!item) return <Screen><ErrorBox message="Item not found." /></Screen>;
  const cost = costs.data?.get(item.id);
  const u = UNIT_SHORT[item.unit] ?? item.unit;

  function toggleActive() {
    if (!item) return;
    const hide = item.is_active;
    Alert.alert(
      hide ? 'Hide this item?' : 'Show this item again?',
      hide ? 'It disappears from the rate list. Nothing is deleted; you can bring it back from “Hidden items”.' : '',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: hide ? 'Hide' : 'Show',
          onPress: () =>
            setActive.mutate(
              { id: item.id, active: !hide },
              { onSuccess: () => hide && router.back(), onError: (e) => Alert.alert('Not saved', friendlyError(e)) },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: item.name }} />
      <Card>
        <Text style={{ fontSize: T.title, fontWeight: '800', color: C.ink }}>{item.name}</Text>
        {itemSub(item) ? <Body color={C.sub}>{itemSub(item)}</Body> : null}
        {!item.is_active ? <Body bold color={C.amber}>Hidden from the rate list</Body> : null}
      </Card>

      <Card>
        <Label>Selling</Label>
        {item.is_wire ? (
          <>
            <Row label="Per metre" value={rupees(item.sell_rate)} color={C.primary} />
            <Row label={`Full coil (${Number(item.coil_length_m)} m)`} value={rupees(item.coil_rate)} color={C.primary} />
          </>
        ) : (
          <Row label={`Per ${u}`} value={rupees(item.sell_rate)} color={C.primary} />
        )}
        {item.mrp ? <Row label="MRP" value={rupees(item.mrp)} /> : null}
        <Row label="Reorder below" value={`${Number(item.min_stock)} ${u}`} />
      </Card>

      {role === 'owner' ? (
        <Card style={{ borderColor: '#D9C9A8', backgroundColor: '#FFFBF2' }}>
          <Label>Buying (only you see this)</Label>
          {cost ? (
            <>
              <Row label={item.is_wire ? 'Per metre' : `Per ${u}`} value={rupees(cost.buy_rate)} />
              {item.is_wire && cost.coil_buy_rate ? <Row label="Full coil" value={rupees(cost.coil_buy_rate)} /> : null}
              <Row
                label="Margin"
                value={`${rupees(Number(item.sell_rate) - Number(cost.buy_rate))} per ${u}`}
                color={Number(item.sell_rate) >= Number(cost.buy_rate) ? C.green : C.red}
              />
            </>
          ) : (
            <Body color={C.sub}>No buying rate entered.</Body>
          )}
        </Card>
      ) : null}

      {role === 'owner' ? (
        <>
          <BigButton title="Edit item / rates" onPress={() => router.push({ pathname: '/item/edit', params: { id: item.id } })} />
          <BigButton title={item.is_active ? 'Hide item' : 'Show item again'} kind="plain" onPress={toggleActive} loading={setActive.isPending} />
        </>
      ) : null}

      {(history.data?.length ?? 0) > 0 ? (
        <Card>
          <Label>Rate changes</Label>
          {history.data!.map((h) => (
            <Row
              key={h.id}
              label={`${showDate(h.changed_at)} · ${FIELD[h.field]}`}
              value={`${h.old_value == null ? '—' : rupees(h.old_value)} → ${h.new_value == null ? '—' : rupees(h.new_value)}`}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
