import { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { BigButton, C, Label, T } from './ui';
import type { EmployeeOverview } from '@/lib/types';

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
              style={{
                flex: 1,
                minHeight: 60,
                borderRadius: 14,
                borderWidth: 2,
                borderColor: on ? color : C.line,
                backgroundColor: on ? color : C.card,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 8,
              }}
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

/** Big name buttons — no typing. */
export function EmployeePicker({
  employees,
  value,
  onChange,
}: {
  employees: EmployeeOverview[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Label>Karigar</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {employees.map((e) => {
          const on = e.id === value;
          return (
            <Pressable
              key={e.id}
              onPress={() => onChange(e.id)}
              style={{
                minHeight: 56,
                paddingHorizontal: 22,
                borderRadius: 28,
                borderWidth: 2,
                borderColor: on ? C.primary : C.line,
                backgroundColor: on ? C.primary : C.card,
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: T.body, fontWeight: '800', color: on ? '#fff' : C.ink }}>{e.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Quick amount chips under an amount field. */
export function AmountChips({ amounts, onPick }: { amounts: number[]; onPick: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {amounts.map((a) => (
        <Pressable
          key={a}
          onPress={() => onPick(a)}
          style={{
            flex: 1,
            minHeight: 50,
            borderRadius: 12,
            backgroundColor: '#EAF1FC',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: T.body, fontWeight: '800', color: C.primary }}>₹{a.toLocaleString('en-IN')}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Asks for a reason, then voids. Works on Android (Alert.prompt is iOS-only). */
export function VoidDialog({
  visible,
  title,
  onCancel,
  onConfirm,
  busy,
}: {
  visible: boolean;
  title: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
  busy?: boolean;
}) {
  const [reason, setReason] = useState('');
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 }}>
        <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 20, gap: 14 }}>
          <Text style={{ fontSize: T.big, fontWeight: '800', color: C.ink }}>{title}</Text>
          <Text style={{ fontSize: T.small, color: C.sub }}>
            The entry stays in history, crossed out, and no longer counts.
          </Text>
          <Label>Reason</Label>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. entered by mistake"
            placeholderTextColor="#9AA0A6"
            style={{
              minHeight: 56,
              borderWidth: 1.5,
              borderColor: C.line,
              borderRadius: 12,
              paddingHorizontal: 14,
              fontSize: T.body,
              color: C.ink,
            }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <BigButton title="Back" kind="plain" onPress={onCancel} />
            </View>
            <View style={{ flex: 1 }}>
              <BigButton
                title="Cancel entry"
                kind="danger"
                loading={busy}
                disabled={!reason.trim()}
                onPress={() => {
                  onConfirm(reason);
                  setReason('');
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
