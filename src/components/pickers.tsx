import { Pressable, ScrollView, Text, View } from 'react-native';
import { C, Label, T } from './ui';

/** Two or three big side-by-side choices. */
export function Toggle<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: { value: V; title: string; color?: string }[];
  onChange: (v: V) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {options.map((o) => {
          const on = o.value === value;
          const color = o.color ?? C.primary;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 48,
                borderRadius: 14,
                borderWidth: 2,
                borderColor: on ? color : C.line,
                backgroundColor: on ? color : C.card,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 8,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              })}
            >
              <Text style={{ fontSize: T.body, fontWeight: '800', color: on ? '#fff' : C.ink, textAlign: 'center' }}>
                {o.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A row of small pill choices that scrolls sideways (categories, units). */
export function Chips({
  values,
  value,
  onChange,
  label,
}: {
  values: string[];
  value: string | null;
  onChange: (v: string | null) => void;
  label?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Label>{label}</Label> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {values.map((v) => {
          const on = v === value;
          return (
            <Pressable
              key={v}
              onPress={() => onChange(on ? null : v)}
              style={({ pressed }) => ({
                paddingHorizontal: 14,
                height: 38,
                borderRadius: 19,
                justifyContent: 'center',
                borderWidth: 1.5,
                borderColor: on ? C.primary : C.line,
                backgroundColor: on ? C.primary : C.card,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              })}
            >
              <Text style={{ fontSize: T.small, fontWeight: '700', color: on ? '#fff' : C.ink }}>{v}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
