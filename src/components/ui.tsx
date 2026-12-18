import { ComponentProps, ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { addMonths, fromISODate, showDate, showMonth, toISODate } from '@/lib/format';

/** Warm paper background, shop-blue, and the saffron from the icon's awning. */
export const C = {
  bg: '#F7F4EE',
  card: '#FFFFFF',
  field: '#FBFAF7',
  ink: '#1B1D21',
  sub: '#6B6F76',
  faint: '#A2A6AD',
  line: '#ECE6DA',
  primary: '#1E4FA0',
  primarySoft: '#E9EFFA',
  primaryInk: '#FFFFFF',
  accent: '#E8962A',
  accentSoft: '#FDF2E1',
  green: '#1E7B45',
  greenSoft: '#E6F4EC',
  red: '#B3261E',
  redSoft: '#FCEBEA',
  amber: '#9A5B00',
};

export const T = {
  title: 24,
  big: 18,
  body: 16,
  small: 14,
  tiny: 12,
};

export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 20, color = C.sub }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

/** A light tick under the finger: makes taps feel real. */
export function tap(kind: 'light' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else
    Haptics.notificationAsync(
      kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    ).catch(() => {});
}

/** inTab: the tab bar already keeps clear of the phone's buttons, so no extra bottom space. */
export function Screen({ children, scroll = true, inTab = false }: { children: ReactNode; scroll?: boolean; inTab?: boolean }) {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    await qc.refetchQueries({ type: 'active' }).catch(() => {});
    setRefreshing(false);
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={inTab ? ['left', 'right'] : ['left', 'right', 'bottom']}>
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
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.card, style, { transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.92 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** A small heading above a group of cards. */
export function Section({ title, right, children }: { title: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <Text style={{ fontSize: T.small, fontWeight: '700', color: C.sub }}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: T.title, fontWeight: '800', color: C.ink, letterSpacing: -0.3 }}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: T.small, color: C.sub, fontWeight: '600' }}>{children}</Text>;
}

export function Body({ children, color, bold }: { children: ReactNode; color?: string; bold?: boolean }) {
  return <Text style={{ fontSize: T.body, lineHeight: 22, color: color ?? C.ink, fontWeight: bold ? '700' : '400' }}>{children}</Text>;
}

export function Row({ label, value, color, strong }: { label: string; value: string; color?: string; strong?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={{ fontSize: T.body, color: C.sub, flexShrink: 1 }}>{label}</Text>
      <Text style={{ fontSize: strong ? T.big : T.body, color: color ?? C.ink, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 2 }} />;
}

/** Round badge with initials; the colour comes from the text, so each name keeps its colour. */
const AVATAR = [
  ['#E9EFFA', '#1E4FA0'],
  ['#FDF2E1', '#9A5B00'],
  ['#E6F4EC', '#1E7B45'],
  ['#F3E8FA', '#6B3FA0'],
  ['#FCEBEA', '#A3352D'],
  ['#E5F4F6', '#1C6B78'],
];
export function Avatar({ text, size = 40 }: { text: string; size?: number }) {
  const words = text.trim().split(/\s+/);
  const initials = ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase() || '?';
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AVATAR[h % AVATAR.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontWeight: '800', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function Pill({ text, color = C.primary, bg = C.primarySoft, icon }: { text: string; color?: string; bg?: string; icon?: IconName }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        backgroundColor: bg,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      {icon ? <Icon name={icon} size={13} color={color} /> : null}
      <Text style={{ color, fontSize: T.tiny, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

type BtnKind = 'primary' | 'plain' | 'danger' | 'ghost';
export function BigButton({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
  icon,
}: {
  title: string;
  onPress: () => void;
  kind?: BtnKind;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
}) {
  const bg = kind === 'primary' ? C.primary : kind === 'danger' ? C.red : kind === 'plain' ? C.primarySoft : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? C.primaryInk : kind === 'ghost' ? C.sub : C.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Icon name={icon} size={19} color={fg} /> : null}
          <Text style={{ color: fg, fontSize: T.body, fontWeight: '700' }}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  prefix,
  suffix,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { label: string; hint?: string; prefix?: string; suffix?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <View style={[s.input, { flexDirection: 'row', alignItems: 'center', borderColor: focused ? C.primary : C.line }]}>
        {prefix ? <Text style={{ fontSize: T.body, color: C.sub, marginRight: 6 }}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={C.faint}
          style={[{ flex: 1, fontSize: T.body, color: C.ink, paddingVertical: 0, height: '100%' }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
        {suffix ? <Text style={{ fontSize: T.small, color: C.sub, marginLeft: 6 }}>{suffix}</Text> : null}
      </View>
      {hint ? <Text style={{ fontSize: T.tiny, color: C.sub }}>{hint}</Text> : null}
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
      <Pressable onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
        <Icon name="calendar-outline" color={C.primary} />
        <Text style={{ fontSize: T.body, color: C.ink }}>{showDate(value)}</Text>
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
      <View style={[s.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }]}>
        <Pressable onPress={() => onChange(addMonths(value, -1))} hitSlop={12} style={s.step}>
          <Icon name="chevron-back" size={22} color={C.primary} />
        </Pressable>
        <Text style={{ fontSize: T.big, fontWeight: '700', color: C.ink }}>{showMonth(value)}</Text>
        <Pressable onPress={() => onChange(addMonths(value, 1))} hitSlop={12} style={s.step}>
          <Icon name="chevron-forward" size={22} color={C.primary} />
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
    <View style={{ backgroundColor: C.redSoft, borderRadius: 14, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Icon name="alert-circle" color={C.red} />
      <Text style={{ color: C.red, fontSize: T.body, flex: 1, lineHeight: 22 }}>{message}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={34} color={C.primary} />
      </View>
      <Text style={{ fontSize: T.big, fontWeight: '800', color: C.ink, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ fontSize: T.body, color: C.sub, textAlign: 'center', lineHeight: 22 }}>{text}</Text> : null}
      {action ? <View style={{ marginTop: 6, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 16,
    gap: 8,
    elevation: 2,
    shadowColor: '#5A4A2A',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 5 },
  btn: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  input: {
    height: 50,
    backgroundColor: C.field,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  step: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
});
