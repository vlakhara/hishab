import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { C, Card, ErrorBox, Label, Loading, MonthStepper, Row, T } from './ui';
import { VoidDialog } from './pickers';
import { useEmployeeLeaves, useUpadLedger, useVoidEntry } from '@/lib/api';
import { firstOfMonth, rupees, showDate, todayISO } from '@/lib/format';
import { friendlyError } from '@/lib/supabase';
import type { Leave, UpadEntry, UpadKind } from '@/lib/types';

function Entry({
  left,
  sub,
  right,
  rightColor,
  voided,
  voidReason,
  onPress,
}: {
  left: string;
  sub?: string;
  right: string;
  rightColor?: string;
  voided?: boolean;
  voidReason?: string | null;
  onPress?: () => void;
}) {
  const strike = voided ? ({ textDecorationLine: 'line-through', color: C.sub } as const) : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: C.line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Text style={[{ fontSize: T.body, color: C.ink, fontWeight: '600', flexShrink: 1 }, strike]}>{left}</Text>
        <Text style={[{ fontSize: T.body, fontWeight: '800', color: rightColor ?? C.ink }, strike]}>{right}</Text>
      </View>
      {sub ? <Text style={{ fontSize: 15, color: C.sub }}>{sub}</Text> : null}
      {voided ? <Text style={{ fontSize: 14, color: C.red }}>Cancelled: {voidReason}</Text> : null}
    </Pressable>
  );
}

// ── Leaves ───────────────────────────────────────────────────
export function LeaveHistory({ employeeId }: { employeeId: string }) {
  const [month, setMonth] = useState(firstOfMonth(todayISO()));
  const leaves = useEmployeeLeaves(employeeId, month);
  const voidEntry = useVoidEntry();
  const [target, setTarget] = useState<Leave | null>(null);
  const [error, setError] = useState<string | null>(null);

  const active = (leaves.data ?? []).filter((l) => !l.voided_at);
  const days = (l: Leave) => (l.day_part === 'full' ? 1 : 0.5);
  const unpaid = active.filter((l) => !l.is_paid).reduce((s, l) => s + days(l), 0);
  const paid = active.filter((l) => l.is_paid).reduce((s, l) => s + days(l), 0);

  return (
    <Card>
      <Label>Raja (રજા)</Label>
      <MonthStepper value={month} onChange={setMonth} />
      <Row label="Unpaid days (cut)" value={String(unpaid)} color={unpaid ? C.red : C.ink} />
      <Row label="Paid days" value={String(paid)} />
      {leaves.isLoading ? <Loading /> : null}
      {(leaves.data ?? []).map((l) => (
        <Entry
          key={l.id}
          left={`${showDate(l.leave_date)} · ${l.day_part === 'full' ? 'Full' : 'Half'}`}
          sub={l.reason ?? undefined}
          right={l.is_paid ? 'Paid' : 'Unpaid'}
          rightColor={l.is_paid ? C.green : C.red}
          voided={!!l.voided_at}
          voidReason={l.void_reason}
          onPress={l.voided_at ? undefined : () => setTarget(l)}
        />
      ))}
      {!leaves.isLoading && (leaves.data ?? []).length === 0 ? (
        <Text style={{ fontSize: T.small, color: C.sub }}>No raja this month.</Text>
      ) : null}
      {error ? <ErrorBox message={error} /> : null}
      <VoidDialog
        visible={!!target}
        title={target ? `Cancel raja of ${showDate(target.leave_date)}?` : ''}
        busy={voidEntry.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={(reason) =>
          target &&
          voidEntry.mutate(
            { table: 'leaves', id: target.id, reason },
            {
              onSuccess: () => (setTarget(null), setError(null)),
              onError: (e) => (setTarget(null), setError(friendlyError(e))),
            },
          )
        }
      />
    </Card>
  );
}

// ── Upad ledger ──────────────────────────────────────────────
const KIND_LABEL: Record<UpadKind, string> = {
  given: 'Upad taken',
  opening_balance: 'Old balance (paper book)',
  salary_recovery: 'Cut from pagar',
  cash_return: 'Returned in cash',
};
const isPlus = (k: UpadKind) => k === 'given' || k === 'opening_balance';

/** Running balance + totals; voided entries are listed but never counted. */
function summarize(entries: UpadEntry[]) {
  const totals = { taken: 0, fromSalary: 0, cash: 0, baaki: 0 };
  const rows: { u: UpadEntry; bal: number }[] = [];
  for (const u of entries) {
    const amt = Number(u.amount);
    if (!u.voided_at) {
      if (isPlus(u.kind)) totals.taken += amt;
      if (u.kind === 'salary_recovery') totals.fromSalary += amt;
      if (u.kind === 'cash_return') totals.cash += amt;
      totals.baaki += isPlus(u.kind) ? amt : -amt;
    }
    rows.push({ u, bal: totals.baaki });
  }
  return { rows: rows.reverse(), ...totals };
}

export function UpadLedger({ employeeId }: { employeeId: string }) {
  const ledger = useUpadLedger(employeeId);
  const voidEntry = useVoidEntry();
  const [target, setTarget] = useState<UpadEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const { rows, taken, fromSalary, cash, baaki } = useMemo(() => summarize(ledger.data ?? []), [ledger.data]);

  const visible = showAll ? rows : rows.slice(0, 15);

  return (
    <Card>
      <Label>Upad (ઉપાડ)</Label>
      <Row label="Total taken" value={rupees(taken)} />
      <Row label="Cut from pagar" value={rupees(fromSalary)} />
      <Row label="Returned in cash" value={rupees(cash)} />
      <Row label="Baaki (outstanding)" value={rupees(baaki)} color={baaki > 0 ? C.amber : C.green} />
      {ledger.isLoading ? <Loading /> : null}
      {visible.map(({ u, bal }) => (
        <Entry
          key={u.id}
          left={`${showDate(u.entry_date)} · ${KIND_LABEL[u.kind]}`}
          sub={[
            u.kind === 'given' && u.recover_this_month ? 'Cut this month' : null,
            u.note,
            u.voided_at ? null : `Baaki after: ${rupees(bal)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
          right={`${isPlus(u.kind) ? '+' : '−'}${rupees(u.amount)}`}
          rightColor={isPlus(u.kind) ? C.amber : C.green}
          voided={!!u.voided_at}
          voidReason={u.void_reason}
          onPress={u.voided_at || u.kind === 'salary_recovery' ? undefined : () => setTarget(u)}
        />
      ))}
      {rows.length > 15 ? (
        <Pressable onPress={() => setShowAll((v) => !v)} style={{ padding: 10, alignItems: 'center' }}>
          <Text style={{ fontSize: T.body, color: C.primary, fontWeight: '700' }}>
            {showAll ? 'Show less' : `Show all ${rows.length}`}
          </Text>
        </Pressable>
      ) : null}
      {!ledger.isLoading && rows.length === 0 ? (
        <Text style={{ fontSize: T.small, color: C.sub }}>No upad yet.</Text>
      ) : null}
      {error ? <ErrorBox message={error} /> : null}
      <VoidDialog
        visible={!!target}
        title={target ? `Cancel ${rupees(target.amount)} of ${showDate(target.entry_date)}?` : ''}
        busy={voidEntry.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={(reason) =>
          target &&
          voidEntry.mutate(
            { table: 'upad_entries', id: target.id, reason },
            {
              onSuccess: () => (setTarget(null), setError(null)),
              onError: (e) => (setTarget(null), setError(friendlyError(e))),
            },
          )
        }
      />
    </Card>
  );
}
