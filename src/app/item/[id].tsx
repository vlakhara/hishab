import { Alert, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, BigButton, C, Card, Divider, ErrorBox, Icon, Loading, Pill, Row, Screen, Section, T, tap } from '@/components/ui';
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
  if (!item)
    return (
      <Screen>
        <ErrorBox message="This item could not be found." />
      </Screen>
    );
  const cost = costs.data?.get(item.id);
  const u = UNIT_SHORT[item.unit] ?? item.unit;
  const owner = role === 'owner';
  const margin = cost ? Number(item.sell_rate) - Number(cost.buy_rate) : null;
  const marginPct = cost && Number(cost.buy_rate) > 0 ? Math.round((margin! / Number(cost.buy_rate)) * 100) : null;

  function toggleActive() {
    if (!item) return;
    const hide = item.is_active;
    Alert.alert(
      hide ? 'Hide this item?' : 'Show this item again?',
      hide ? 'It goes off the rate list. Nothing is deleted. You can bring it back from “Hidden”.' : undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: hide ? 'Hide' : 'Show',
          onPress: () =>
            setActive.mutate(
              { id: item.id, active: !hide },
              {
                onSuccess: () => {
                  tap('success');
                  if (hide) router.back();
                },
                onError: (e) => Alert.alert('Not saved', friendlyError(e)),
              },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 6 }}>
        <Avatar text={item.brand || item.category || item.name} size={64} />
        <Text style={{ fontSize: T.title, fontWeight: '800', color: C.ink, textAlign: 'center' }}>{item.name}</Text>
        {itemSub(item) ? <Text style={{ fontSize: T.body, color: C.sub, textAlign: 'center' }}>{itemSub(item)}</Text> : null}
        {!item.is_active ? <Pill text="Hidden from the rate list" color={C.amber} bg={C.accentSoft} icon="eye-off-outline" /> : null}
      </View>

      <Card style={{ alignItems: 'center', gap: 2, paddingVertical: 20 }}>
        <Text style={{ fontSize: T.small, color: C.sub, fontWeight: '600' }}>Selling price</Text>
        <Text style={{ fontSize: 34, fontWeight: '800', color: C.primary, letterSpacing: -0.5 }}>
          {rupees(item.sell_rate)}
          <Text style={{ fontSize: T.big, color: C.sub, fontWeight: '600' }}> / {u}</Text>
        </Text>
        {item.is_wire && item.coil_rate ? (
          <Text style={{ fontSize: T.body, color: C.ink, fontWeight: '700' }}>
            Full coil ({Number(item.coil_length_m)} m): {rupees(item.coil_rate)}
          </Text>
        ) : null}
        {item.mrp ? <Text style={{ fontSize: T.small, color: C.sub }}>MRP {rupees(item.mrp)}</Text> : null}
      </Card>

      {owner ? (
        <Section title="Buying · only you see this">
          <Card style={{ backgroundColor: '#FFFBF3' }}>
            {cost ? (
              <>
                <Row label={item.is_wire ? 'Per metre' : `Per ${u}`} value={rupees(cost.buy_rate)} />
                {item.is_wire && cost.coil_buy_rate ? <Row label="Full coil" value={rupees(cost.coil_buy_rate)} /> : null}
                <Divider />
                <Row
                  label="Your margin"
                  value={`${rupees(margin)} / ${u}${marginPct != null ? `  (${marginPct}%)` : ''}`}
                  color={margin! >= 0 ? C.green : C.red}
                />
              </>
            ) : (
              <Text style={{ fontSize: T.body, color: C.sub }}>No buying rate yet. Add it with Edit.</Text>
            )}
          </Card>
        </Section>
      ) : null}

      <Section title="Stock">
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="cube-outline" color={C.primary} />
            <Text style={{ fontSize: T.body, color: C.ink, flex: 1 }}>
              Reorder when below {Number(item.min_stock)} {u}
            </Text>
          </View>
          <Text style={{ fontSize: T.tiny, color: C.sub }}>Stock counting comes in the next update.</Text>
        </Card>
      </Section>

      {owner ? (
        <View style={{ gap: 10 }}>
          <BigButton title="Edit item and rates" icon="create-outline" onPress={() => router.push({ pathname: '/item/edit', params: { id: item.id } })} />
          <BigButton
            title={item.is_active ? 'Hide item' : 'Show item again'}
            kind="ghost"
            icon={item.is_active ? 'eye-off-outline' : 'eye-outline'}
            onPress={toggleActive}
            loading={setActive.isPending}
          />
        </View>
      ) : null}

      {(history.data?.length ?? 0) > 0 ? (
        <Section title="Price changes">
          <Card style={{ gap: 0 }}>
            {history.data!.map((h, n) => (
              <View key={h.id}>
                {n > 0 ? <Divider /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 }}>
                  <Icon
                    name={Number(h.new_value) >= Number(h.old_value) ? 'trending-up' : 'trending-down'}
                    color={Number(h.new_value) >= Number(h.old_value) ? C.red : C.green}
                    size={18}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: T.small, color: C.ink, fontWeight: '600' }}>{FIELD[h.field]}</Text>
                    <Text style={{ fontSize: T.tiny, color: C.sub }}>{showDate(h.changed_at)}</Text>
                  </View>
                  <Text style={{ fontSize: T.small, color: C.ink, fontWeight: '700' }}>
                    {h.old_value == null ? '—' : rupees(h.old_value)} → {h.new_value == null ? '—' : rupees(h.new_value)}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}
