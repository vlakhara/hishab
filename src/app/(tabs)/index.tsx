import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Chips } from '@/components/pickers';
import { C, ErrorBox, Loading, T } from '@/components/ui';
import { useItemCosts, useItems } from '@/lib/api';
import { rupees } from '@/lib/format';
import { itemSub, rateText, searchItems, UNIT_SHORT } from '@/lib/items';
import { useRole } from '@/lib/role';
import { friendlyError } from '@/lib/supabase';
import type { Item, ItemCost } from '@/lib/types';

const HIDDEN = 'Hidden items';

export default function RateList() {
  const router = useRouter();
  const { role } = useRole();
  const items = useItems();
  const costs = useItemCosts();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);

  const all = useMemo(() => items.data ?? [], [items.data]);
  const categories = useMemo(() => {
    const set = new Set(all.filter((i) => i.is_active && i.category).map((i) => i.category as string));
    const list = [...set].sort();
    return role === 'owner' && all.some((i) => !i.is_active) ? [...list, HIDDEN] : list;
  }, [all, role]);

  const shown = useMemo(() => {
    const pool =
      category === HIDDEN ? all.filter((i) => !i.is_active) : all.filter((i) => i.is_active && (!category || i.category === category));
    return searchItems(pool, deferredQuery);
  }, [all, category, deferredQuery]);

  const open = useCallback((id: string) => router.push({ pathname: '/item/[id]', params: { id } }), [router]);
  const costMap = costs.data;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['left', 'right']}>
      <View style={{ paddingHorizontal: 14, paddingTop: 4, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 12 }}>
          <Text style={{ fontSize: 16 }}>🔍</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search: name, brand, size"
            placeholderTextColor="#9AA0A6"
            autoCorrect={false}
            style={{ flex: 1, height: 48, fontSize: T.body, color: C.ink, paddingHorizontal: 10 }}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <Text style={{ fontSize: 18, color: C.sub }}>✕</Text>
            </Pressable>
          ) : null}
        </View>
        {categories.length > 0 ? <Chips values={categories} value={category} onChange={setCategory} /> : null}
        {items.error ? <ErrorBox message={friendlyError(items.error)} /> : null}
      </View>

      {items.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => <Row item={item} cost={costMap?.get(item.id)} onPress={open} />}
          contentContainerStyle={{ padding: 14, gap: 8, paddingBottom: role === 'owner' ? 96 : 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={16}
          maxToRenderPerBatch={20}
          windowSize={11}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={items.isRefetching}
              onRefresh={() => {
                items.refetch();
                if (role === 'owner') costs.refetch();
              }}
              colors={[C.primary]}
            />
          }
          ListEmptyComponent={
            <Text style={{ fontSize: T.body, color: C.sub, textAlign: 'center', marginTop: 30 }}>
              {all.length === 0
                ? role === 'owner'
                  ? 'No items yet. Tap “+ Add item”.'
                  : 'No items yet. The owner adds them.'
                : `Nothing matches “${query}”.`}
            </Text>
          }
          ListHeaderComponent={
            shown.length > 0 ? (
              <Text style={{ fontSize: T.small, color: C.sub, marginBottom: 2 }}>
                {shown.length} item{shown.length === 1 ? '' : 's'}
              </Text>
            ) : undefined
          }
        />
      )}

      {role === 'owner' ? (
        <Pressable
          onPress={() => router.push('/item/edit')}
          style={({ pressed }) => ({
            position: 'absolute',
            right: 18,
            bottom: 18,
            backgroundColor: C.primary,
            borderRadius: 28,
            paddingHorizontal: 22,
            height: 56,
            justifyContent: 'center',
            elevation: 4,
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
            transform: [{ scale: pressed ? 0.95 : 1 }],
          })}
        >
          <Text style={{ color: '#fff', fontSize: T.body, fontWeight: '800' }}>+ Add item</Text>
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

const Row = memo(function Row({ item, cost, onPress }: { item: Item; cost?: ItemCost; onPress: (id: string) => void }) {
  const sub = itemSub(item);
  return (
    <Pressable
      onPress={() => onPress(item.id)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? '#EEF3FB' : C.card,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: C.line,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        opacity: item.is_active ? 1 : 0.55,
      })}
    >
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
      <View style={{ alignItems: 'flex-end', gap: 2, maxWidth: '50%' }}>
        <Text style={{ fontSize: T.body, fontWeight: '800', color: C.primary }} numberOfLines={2}>
          {rateText(item)}
        </Text>
        {cost ? (
          <Text style={{ fontSize: 12, color: C.sub }}>
            buy {rupees(cost.buy_rate)}/{UNIT_SHORT[item.unit] ?? item.unit}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});
