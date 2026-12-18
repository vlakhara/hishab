import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Chips, Toggle } from '@/components/pickers';
import { BigButton, C, Card, ErrorBox, Field, Label, Loading, Screen, T } from '@/components/ui';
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
      { onSuccess: () => router.back(), onError: (e) => setError(friendlyError(e)) },
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: item ? 'Edit item' : 'Add item' }} />
      <Toggle
        label="Type"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'normal', title: 'Normal item' },
          { value: 'wire', title: 'Wire (coil + metre)' },
        ]}
      />
      <Field label="Name" value={name} onChangeText={setName} placeholder={isWire ? 'e.g. Wire 1.5 sq mm' : 'e.g. Switch 6A'} />
      <Field label="Brand (optional)" value={brand} onChangeText={setBrand} placeholder="e.g. Anchor" />
      {brands.length > 0 ? <Chips values={brands} value={brand || null} onChange={(v) => setBrand(v ?? '')} /> : null}
      <Field label="Size / spec (optional)" value={size} onChangeText={setSize} placeholder={isWire ? 'e.g. Red, FR' : 'e.g. 6A, 1 way'} />
      <Field label="Category (optional)" value={category} onChangeText={setCategory} placeholder="e.g. Switches" />
      {categories.length > 0 ? <Chips values={categories} value={category || null} onChange={(v) => setCategory(v ?? '')} /> : null}
      {!isWire ? <Chips label="Sold by" values={[...UNITS]} value={unit} onChange={(v) => v && setUnit(v as Unit)} /> : null}

      <Card>
        <Label>Selling rate</Label>
        {isWire ? (
          <>
            <Field label="Coil length (metres)" value={coilLen} onChangeText={setCoilLen} keyboardType="decimal-pad" />
            <Field label="Rate per metre (₹)" value={sell} onChangeText={setSell} keyboardType="decimal-pad" />
            <Field label={`Full coil price (₹)${len ? `, ${len} m` : ''}`} value={coilRate} onChangeText={setCoilRate} keyboardType="decimal-pad" />
          </>
        ) : (
          <Field label={`Rate per ${unit} (₹)`} value={sell} onChangeText={setSell} keyboardType="decimal-pad" />
        )}
        <Field label="MRP (optional)" value={mrp} onChangeText={setMrp} keyboardType="decimal-pad" />
      </Card>

      <Card style={{ borderColor: '#D9C9A8', backgroundColor: '#FFFBF2' }}>
        <Label>Buying rate (only you see this)</Label>
        <Field label={isWire ? 'Buying per metre (₹)' : `Buying per ${unit} (₹)`} value={buy} onChangeText={setBuy} keyboardType="decimal-pad" />
        {isWire ? <Field label="Buying per full coil (₹, optional)" value={coilBuy} onChangeText={setCoilBuy} keyboardType="decimal-pad" /> : null}
      </Card>

      <Field
        label={`Reorder when stock is at or below (${isWire ? 'metres' : unit})`}
        value={minStock}
        onChangeText={setMinStock}
        keyboardType="decimal-pad"
        hint="Stock counting starts in the next stage."
      />
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title={item ? 'Save changes' : 'Add item'} onPress={submit} loading={save.isPending} />
      <Text style={{ fontSize: T.small, color: C.sub, textAlign: 'center' }}>Every rate change is kept in the item’s history.</Text>
    </Screen>
  );
}
