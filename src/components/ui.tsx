import { ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { addMonths, fromISODate, showDate, showMonth, toISODate } from '@/lib/format';

export const C = {
  bg: '#F6F4EF',
  card: '#FFFFFF',
  ink: '#1F2328',
  sub: '#5E6670',
  line: '#E3DFD6',
  primary: '#1E5BB8',
  primaryInk: '#FFFFFF',
  green: '#1E7B45',
  red: '#B3261E',
  amber: '#9A5B00',
};

export const T = {
  title: 26,
  big: 22,
  body: 19,
  small: 16,
};

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    await qc.refetchQueries({ type: 'active' }).catch(() => {});
    setRefreshing(false);
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['left', 'right', 'bottom']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[C.primary]} />}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, padding: 16, gap: 14 }}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const body = <View style={[s.card, style]}>{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      {body}
    </Pressable>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: T.title, fontWeight: '700', color: C.ink }}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: T.small, color: C.sub, fontWeight: '600' }}>{children}</Text>;
}

export function Body({ children, color, bold }: { children: ReactNode; color?: string; bold?: boolean }) {
  return <Text style={{ fontSize: T.body, color: color ?? C.ink, fontWeight: bold ? '700' : '400' }}>{children}</Text>;
}

export function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.row}>
      <Text style={{ fontSize: T.body, color: C.sub, flexShrink: 1 }}>{label}</Text>
      <Text style={{ fontSize: T.body, color: color ?? C.ink, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

type BtnKind = 'primary' | 'plain' | 'danger';
export function BigButton({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: BtnKind;
  loading?: boolean;
  disabled?: boolean;
}) {
  const bg = kind === 'primary' ? C.primary : kind === 'danger' ? C.red : C.card;
  const fg = kind === 'plain' ? C.primary : C.primaryInk;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        kind === 'plain' && { borderWidth: 2, borderColor: C.primary },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: T.big, fontWeight: '700' }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor="#9AA0A6" style={s.input} {...props} />
      {hint ? <Text style={{ fontSize: 14, color: C.sub }}>{hint}</Text> : null}
    </View>
  );
}

export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  minimumDate?: string;
  maximumDate?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <Pressable onPress={() => setOpen(true)} style={s.input}>
        <Text style={{ fontSize: T.big, color: C.ink }}>📅 {showDate(value)}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          value={fromISODate(value)}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          minimumDate={minimumDate ? fromISODate(minimumDate) : undefined}
          maximumDate={maximumDate ? fromISODate(maximumDate) : undefined}
          onChange={(event, d) => {
            setOpen(Platform.OS === 'ios');
            if (event.type === 'set' && d) onChange(toISODate(d));
          }}
        />
      )}
    </View>
  );
}

/** ‹ Dec 2026 › — value is always 'YYYY-MM-01'. */
export function MonthStepper({ label, value, onChange }: { label?: string; value: string; onChange: (m: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Label>{label}</Label> : null}
      <View style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }]}>
        <Pressable onPress={() => onChange(addMonths(value, -1))} hitSlop={12} style={s.step}>
          <Text style={s.stepTxt}>‹</Text>
        </Pressable>
        <Text style={{ fontSize: T.big, fontWeight: '700', color: C.ink }}>{showMonth(value)}</Text>
        <Pressable onPress={() => onChange(addMonths(value, 1))} hitSlop={12} style={s.step}>
          <Text style={s.stepTxt}>›</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: 40, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={C.primary} />
    </View>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <View style={{ backgroundColor: '#FDECEA', borderRadius: 12, padding: 14 }}>
      <Text style={{ color: C.red, fontSize: T.body }}>{message}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: C.card,
    borderRadius: 18,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: C.line,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 4 },
  btn: { minHeight: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  input: {
    minHeight: 58,
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: T.big,
    color: C.ink,
    justifyContent: 'center',
  },
  step: { width: 52, height: 50, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { fontSize: 34, color: C.primary, fontWeight: '700' },
});
