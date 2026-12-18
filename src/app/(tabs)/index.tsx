import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chips } from '@/components/pickers';
import { Avatar, BigButton, C, EmptyState, ErrorBox, Icon, Loading, T, tap } from '@/components/ui';
import { useItemCosts, useItems } from '@/lib/api';
import { rupees } from '@/lib/format';
import { itemSub, searchItems, UNIT_SHORT } from '@/lib/items';
import { useRole } from '@/lib/role';
import { friendlyError } from '@/lib/supabase';
import type { Item, ItemCost } from '@/lib/types';

const HIDDEN = 'Hidden';

export default function RateList() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { role } = useRole();
  const items = useItems();
  const costs = useItemCosts();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);
  const owner = role === 'owner';

  const all = useMemo(() => items.data ?? [], [items.data]);
  const activeCount = useMemo(() => all.filter((i) => i.is_active).length, [all]);
  const categories = useMemo(() => {
    const list = [...new Set(all.filter((i) => i.is_active && i.category).map((i) => i.category as string))].sort();
    return owner && all.some((i) => !i.is_active) ? [...list, HIDDEN] : list;
  }, [all, owner]);

  const shown = useMemo(() => {
    const pool =
      category === HIDDEN ? all.filter((i) => !i.is_active) : all.filter((i) => i.is_active && (!category || i.category === category));
    return searchItems(pool, deferredQuery);
  }, [all, category, deferredQuery]);

  const open = useCallback(
    (id: string) => {
      tap();
      router.push({ pathname: '/item/[id]', params: { id } });
    },
    [router],
  );
  const addItem = () => router.push('/item/edit');
  const costMap = costs.data;

  const header = (
    <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 10, gap: 12, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ fontSize: T.small, color: C.accent, fontWeight: '800', letterSpacing: 0.5 }}>DUKAAN</Text>
          <Text style={{ fontSize: 28, fontWeight: '800', color: C.ink, letterSpacing: -0.5 }}>Rate list</Text>
        </View>
        {activeCount > 0 ? (
          <Text style={{ fontSize: T.small, color: C.sub, marginBottom: 5 }}>
            {activeCount} item{activeCount === 1 ? '' : 's'}
          </Text>
        ) : null}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: C.card,
          borderRadius: 16,
          paddingHorizontal: 14,
          elevation: 2,
          shadowColor: '#5A4A2A',
          shadowOpacity: 0.07,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
        }}
      >
        <Icon name="search" size={19} color={C.faint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search wire, switch, brand…"
          placeholderTextColor={C.faint}
          autoCorrect={false}
          returnKeyType="search"
          style={{ flex: 1, height: 50, fontSize: T.body, color: C.ink, paddingHorizontal: 10 }}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Icon name="close-circle" size={20} color={C.faint} />
          </Pressable>
        ) : null}
      </View>
      {categories.length > 1 ? <Chips values={categories} value={category} onChange={setCategory} /> : null}
      {items.error ? <ErrorBox message={friendlyError(items.error)} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {header}
      {items.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => <Row item={item} cost={costMap?.get(item.id)} onPress={open} />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, gap: 10, paddingBottom: owner ? 100 : 24, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={14}
          maxToRenderPerBatch={20}
          windowSize={11}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={items.isRefetching}
              onRefresh={() => {
                items.refetch();
                if (owner) costs.refetch();
              }}
              colors={[C.primary]}
            />
          }
          ListEmptyComponent={
            all.length === 0 ? (
              <EmptyState
                icon="pricetags-outline"
                title="No items yet"
                text={owner ? 'Add your first item, or send the rate list photos to load many at once.' : 'The owner will add the items and rates.'}
                action={owner ? <BigButton title="Add first item" icon="add" onPress={addItem} /> : undefined}
              />
            ) : (
              <EmptyState icon="search-outline" title="Nothing found" text={`No item matches “${query}”. Try fewer words, or just the brand.`} />
            )
          }
        />
      )}

      {owner && all.length > 0 ? (
        <Pressable
          onPress={() => {
            tap();
            addItem();
          }}
          style={({ pressed }) => ({
            position: 'absolute',
            right: 18,
            bottom: 18,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: C.primary,
            borderRadius: 28,
            paddingLeft: 16,
            paddingRight: 20,
            height: 54,
            elevation: 6,
            shadowColor: C.primary,
            shadowOpacity: 0.3,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            transform: [{ scale: pressed ? 0.95 : 1 }],
          })}
        >
          <Icon name="add" size={24} color="#fff" />
          <Text style={{ color: '#fff', fontSize: T.body, fontWeight: '800' }}>Add item</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const Row = memo(function Row({ item, cost, onPress }: { item: Item; cost?: ItemCost; onPress: (id: string) => void }) {
  const sub = itemSub(item);
  const u = UNIT_SHORT[item.unit] ?? item.unit;
  return (
    <Pressable
      onPress={() => onPress(item.id)}
      style={({ pressed }) => ({
        backgroundColor: C.card,
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        opacity: item.is_active ? (pressed ? 0.85 : 1) : 0.5,
        transform: [{ scale: pressed ? 0.985 : 1 }],
        elevation: 1,
        shadowColor: '#5A4A2A',
        shadowOpacity: 0.05,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      })}
    >
      <Avatar text={item.brand || item.category || item.name} size={42} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: T.body, fontWeight: '700', color: C.ink }} numberOfLines={2}>
          {item.name}
        </Text>
        {sub ? (
          <Text style={{ fontSize: T.small, color: C.sub }} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontSize: T.big, fontWeight: '800', color: C.ink }}>
          {rupees(item.sell_rate)}
          <Text style={{ fontSize: T.small, fontWeight: '600', color: C.sub }}>/{u}</Text>
        </Text>
        {item.is_wire && item.coil_rate ? (
          <Text style={{ fontSize: T.tiny, color: C.sub, fontWeight: '600' }}>coil {rupees(item.coil_rate)}</Text>
        ) : null}
        {cost ? <Text style={{ fontSize: T.tiny, color: C.amber, fontWeight: '600' }}>buy {rupees(cost.buy_rate)}</Text> : null}
      </View>
    </Pressable>
  );
});
