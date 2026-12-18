import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Chips, Toggle } from '@/components/pickers';
import { BigButton, C, Card, ErrorBox, Field, Loading, Screen, Section, T, tap } from '@/components/ui';
import { useItemCosts, useItems, useSaveItem } from '@/lib/api';
import { parseAmount } from '@/lib/format';
import { useRole } from '@/lib/role';
import { friendlyError } from '@/lib/supabase';
import { Item, ItemCost, Unit, UNITS } from '@/lib/types';

const str = (v: string | null | undefined) => (v == null ? '' : String(Number(v)));

export default function EditItemScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { role } = useRole();
  const items = useItems();
  const costs = useItemCosts();
  if (role !== 'owner') return <Screen><ErrorBox message="Only the owner can change items and rates." /></Screen>;
  if (items.isLoading || (id && costs.isLoading)) return <Loading />;
  const item = id ? items.data?.find((i) => i.id === id) : undefined;
  if (id && !item) return <Screen><ErrorBox message="Item not found." /></Screen>;
  return <ItemFormScreen item={item} cost={item ? costs.data?.get(item.id) : undefined} all={items.data ?? []} />;
}

function ItemFormScreen({ item, cost, all }: { item?: Item; cost?: ItemCost; all: Item[] }) {
  const router = useRouter();
  const save = useSaveItem();
  const [kind, setKind] = useState<'normal' | 'wire'>(item?.is_wire ? 'wire' : 'normal');
  const [name, setName] = useState(item?.name ?? '');
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [size, setSize] = useState(item?.size ?? '');
  const [category, setCategory] = useState(item?.category ?? '');
  const [unit, setUnit] = useState<Unit>(item && !item.is_wire ? item.unit : 'pcs');
  const [sell, setSell] = useState(str(item?.sell_rate));
  const [buy, setBuy] = useState(str(cost?.buy_rate));
  const [coilLen, setCoilLen] = useState(item?.coil_length_m ? str(item.coil_length_m) : '90');
  const [coilRate, setCoilRate] = useState(str(item?.coil_rate));
  const [coilBuy, setCoilBuy] = useState(str(cost?.coil_buy_rate));
  const [mrp, setMrp] = useState(str(item?.mrp));
  const [minStock, setMinStock] = useState(str(item?.min_stock) || '0');
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => [...new Set(all.map((i) => i.category).filter(Boolean) as string[])].sort(), [all]);
  const brands = useMemo(() => [...new Set(all.map((i) => i.brand).filter(Boolean) as string[])].sort(), [all]);
  const isWire = kind === 'wire';
  const len = parseAmount(coilLen);

  function submit() {
    const sellN = parseAmount(sell);
    const buyN = buy.trim() ? parseAmount(buy) : null;
    const coilRateN = parseAmount(coilRate);
    const coilBuyN = coilBuy.trim() ? parseAmount(coilBuy) : null;
    const mrpN = mrp.trim() ? parseAmount(mrp) : null;
    const minN = parseAmount(minStock) ?? 0;
    if (!name.trim()) return setError('Please enter the item name.');
    if (sellN == null || sellN < 0) return setError(isWire ? 'Please enter the rate per metre.' : 'Please enter the selling rate.');
    if (buy.trim() && (buyN == null || buyN < 0)) return setError('Buying rate is not a valid number.');
    if (isWire && (len == null || len <= 0)) return setError('Please enter the coil length in metres.');
    if (isWire && (coilRateN == null || coilRateN < 0)) return setError('Please enter the full coil price.');
    if (minN < 0) return setError('Reorder level cannot be negative.');
    setError(null);
    save.mutate(
      {
        id: item?.id ?? null,
        name,
        brand,
        size,
        category,
        unit: isWire ? 'metre' : unit,
        isWire,
        coilLength: isWire ? len : null,
        sellRate: sellN,
        coilRate: isWire ? coilRateN : null,
        mrp: mrpN,
        minStock: minN,
        buyRate: buyN,
        coilBuyRate: isWire ? coilBuyN : null,
      },
      {
        onSuccess: () => {
          tap('success');
          router.back();
        },
        onError: (e) => {
          tap('warning');
          setError(friendlyError(e));
        },
      },
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: item ? 'Edit item' : 'New item' }} />
      <Toggle
        value={kind}
        onChange={setKind}
        options={[
          { value: 'normal', title: 'Normal item' },
          { value: 'wire', title: 'Wire (coil + metre)' },
        ]}
      />

      <Section title="What is it?">
        <Card style={{ gap: 14 }}>
          <Field label="Name" value={name} onChangeText={setName} placeholder={isWire ? 'e.g. Wire 1.5 sq mm' : 'e.g. Switch 6A'} />
          <Field label="Brand" value={brand} onChangeText={setBrand} placeholder="e.g. Anchor (optional)" />
          {brands.length > 0 ? <Chips values={brands} value={brand || null} onChange={(v) => setBrand(v ?? '')} /> : null}
          <Field label="Size / spec" value={size} onChangeText={setSize} placeholder={isWire ? 'e.g. Red, FR (optional)' : 'e.g. 6A, 1 way (optional)'} />
          <Field label="Category" value={category} onChangeText={setCategory} placeholder="e.g. Switches (optional)" />
          {categories.length > 0 ? <Chips values={categories} value={category || null} onChange={(v) => setCategory(v ?? '')} /> : null}
          {!isWire ? <Chips label="Sold by" values={[...UNITS]} value={unit} onChange={(v) => v && setUnit(v as Unit)} /> : null}
        </Card>
      </Section>

      <Section title="Selling price">
        <Card style={{ gap: 14 }}>
          {isWire ? (
            <>
              <Field label="Coil length" value={coilLen} onChangeText={setCoilLen} keyboardType="decimal-pad" suffix="metres" />
              <Field label="Rate per metre" value={sell} onChangeText={setSell} keyboardType="decimal-pad" prefix="₹" suffix="/ m" />
              <Field label="Full coil price" value={coilRate} onChangeText={setCoilRate} keyboardType="decimal-pad" prefix="₹" suffix={len ? `/ ${len} m` : undefined} />
            </>
          ) : (
            <Field label="Selling rate" value={sell} onChangeText={setSell} keyboardType="decimal-pad" prefix="₹" suffix={`/ ${unit}`} />
          )}
          <Field label="MRP (optional)" value={mrp} onChangeText={setMrp} keyboardType="decimal-pad" prefix="₹" />
        </Card>
      </Section>

      <Section title="Buying price · only you see this">
        <Card style={{ gap: 14, backgroundColor: '#FFFBF3' }}>
          <Field label="Buying rate" value={buy} onChangeText={setBuy} keyboardType="decimal-pad" prefix="₹" suffix={isWire ? '/ m' : `/ ${unit}`} />
          {isWire ? <Field label="Buying per full coil (optional)" value={coilBuy} onChangeText={setCoilBuy} keyboardType="decimal-pad" prefix="₹" /> : null}
        </Card>
      </Section>

      <Section title="Stock alert">
        <Card>
          <Field
            label="Put on the reorder list when stock is below"
            value={minStock}
            onChangeText={setMinStock}
            keyboardType="decimal-pad"
            suffix={isWire ? 'metres' : unit}
          />
        </Card>
      </Section>

      {error ? <ErrorBox message={error} /> : null}
      <BigButton title={item ? 'Save changes' : 'Add item'} icon="checkmark" onPress={submit} loading={save.isPending} />
      <Text style={{ fontSize: T.tiny, color: C.sub, textAlign: 'center' }}>Old prices are kept in the item’s history.</Text>
    </Screen>
  );
}
