import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BigButton, Body, C, Card, ErrorBox, Field, Label, Loading, MonthStepper, Screen, T } from '@/components/ui';
import { useSettings, useUpdateSettings } from '@/lib/api';
import type { AppSettings } from '@/lib/types';
import { parseAmount } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';

type Mode = 'fixed_divisor' | 'days_in_month';

function Choice({ selected, title, sub, onPress }: { selected: boolean; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderWidth: 2,
        borderColor: selected ? C.primary : C.line,
        backgroundColor: selected ? '#EAF1FC' : C.card,
        borderRadius: 14,
        padding: 14,
        gap: 4,
      }}
    >
      <Text style={{ fontSize: T.body, fontWeight: '700', color: C.ink }}>
        {selected ? '◉ ' : '○ '}
        {title}
      </Text>
      <Text style={{ fontSize: 13, color: C.sub }}>{sub}</Text>
    </Pressable>
  );
}

export default function Settings() {
  const settings = useSettings();
  if (settings.isLoading) return <Loading />;
  if (!settings.data) return <ErrorBox message={friendlyError(settings.error)} />;
  return <SettingsForm initial={settings.data} />;
}

function SettingsForm({ initial }: { initial: AppSettings }) {
  const update = useUpdateSettings();
  const [shopName, setShopName] = useState(initial.shop_name);
  const [mode, setMode] = useState<Mode>(initial.day_rate_mode);
  const [divisor, setDivisor] = useState(String(Number(initial.day_rate_divisor)));
  const [startMonth, setStartMonth] = useState(initial.books_start_month);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function save() {
    const d = parseAmount(divisor);
    if (mode === 'fixed_divisor' && (d == null || d < 1 || d > 31)) return setError('Divide by must be between 1 and 31.');
    setError(null);
    update.mutate(
      {
        shop_name: shopName.trim() || 'My Shop',
        day_rate_mode: mode,
        ...(mode === 'fixed_divisor' ? { day_rate_divisor: d! } : {}),
        ...(startMonth !== initial.books_start_month ? { books_start_month: startMonth } : {}),
      },
      { onSuccess: () => setSaved(true), onError: (e) => setError(friendlyError(e)) },
    );
  }

  return (
    <Screen>
      <Field label="Shop name" value={shopName} onChangeText={(v) => (setSaved(false), setShopName(v))} />
      <Card>
        <Label>Unpaid leave: one day&apos;s salary =</Label>
        <View style={{ gap: 10 }}>
          <Choice
            selected={mode === 'fixed_divisor'}
            title={`Monthly salary ÷ ${divisor || '30'}`}
            sub="Same rate every month (default ÷ 30)."
            onPress={() => (setSaved(false), setMode('fixed_divisor'))}
          />
          {mode === 'fixed_divisor' ? (
            <Field label="Divide by" value={divisor} onChangeText={(v) => (setSaved(false), setDivisor(v))} keyboardType="number-pad" />
          ) : null}
          <Choice
            selected={mode === 'days_in_month'}
            title="Monthly salary ÷ days in that month"
            sub="Rate changes month to month (28–31)."
            onPress={() => (setSaved(false), setMode('days_in_month'))}
          />
        </View>
        <Body color={C.sub}>Changing this affects only months not yet settled.</Body>
      </Card>
      <Card>
        <MonthStepper
          label="Records start from (first month to settle in the app)"
          value={startMonth}
          onChange={(m) => (setSaved(false), setStartMonth(m))}
        />
        <Body color={C.sub}>Earlier months stay in the paper book. This can change only until the first month is settled.</Body>
      </Card>
      {error ? <ErrorBox message={error} /> : null}
      {saved ? <Body color={C.green}>✓ Saved</Body> : null}
      <BigButton title="Save" onPress={save} loading={update.isPending} />
    </Screen>
  );
}
