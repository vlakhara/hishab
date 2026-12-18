import { Pressable, ScrollView, Text, View } from 'react-native';
import { C, Label, T, tap } from './ui';

/** Segmented switch: two or three choices in one rounded bar. */
export function Toggle<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: V;
  options: { value: V; title: string; color?: string }[];
  onChange: (v: V) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Label>{label}</Label> : null}
      <View style={{ flexDirection: 'row', backgroundColor: '#EFEAE0', borderRadius: 14, padding: 4, gap: 4 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => {
                if (!on) tap();
                onChange(o.value);
              }}
              style={{
                flex: 1,
                height: 42,
                borderRadius: 11,
                backgroundColor: on ? C.card : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
                elevation: on ? 1 : 0,
                shadowColor: '#000',
                shadowOpacity: on ? 0.08 : 0,
                shadowRadius: 4,
                shadowOffset: { width: 0, height: 1 },
              }}
            >
              <Text style={{ fontSize: T.small, fontWeight: '700', color: on ? (o.color ?? C.primary) : C.sub, textAlign: 'center' }}>
                {o.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A row of small pill choices that scrolls sideways (categories, brands, units). */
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
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingRight: 8 }}
        keyboardShouldPersistTaps="handled"
      >
        {values.map((v) => {
          const on = v === value;
          return (
            <Pressable
              key={v}
              onPress={() => {
                tap();
                onChange(on ? null : v);
              }}
              style={({ pressed }) => ({
                paddingHorizontal: 14,
                height: 36,
                borderRadius: 18,
                justifyContent: 'center',
                backgroundColor: on ? C.primary : C.card,
                borderWidth: on ? 0 : 1,
                borderColor: C.line,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              })}
            >
              <Text style={{ fontSize: T.small, fontWeight: '600', color: on ? '#fff' : C.ink }}>{v}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
