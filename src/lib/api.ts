import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { useRole } from './role';
import type { Item, ItemCost, Member, RateChange, Unit } from './types';

async function must<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

// ── Items ────────────────────────────────────────────────────
export function useItems() {
  return useQuery({
    queryKey: ['items'],
    queryFn: () => must<Item[]>(supabase.from('items').select('*').order('name')),
    placeholderData: keepPreviousData,
  });
}

/** Buying rates by item id. Owner only; helpers never ask (and the database would refuse). */
export function useItemCosts() {
  const { role } = useRole();
  return useQuery({
    queryKey: ['item_costs'],
    enabled: role === 'owner',
    queryFn: async () => {
      const rows = await must<ItemCost[]>(supabase.from('item_costs').select('item_id, buy_rate, coil_buy_rate'));
      return new Map(rows.map((r) => [r.item_id, r]));
    },
  });
}

export function useRateHistory(itemId: string) {
  return useQuery({
    queryKey: ['rate_history', itemId],
    queryFn: () =>
      must<RateChange[]>(
        supabase
          .from('rate_history')
          .select('id, field, old_value, new_value, changed_at')
          .eq('item_id', itemId)
          .order('changed_at', { ascending: false })
          .limit(30),
      ),
  });
}

export type ItemForm = {
  id: string | null;
  name: string;
  brand: string;
  size: string;
  category: string;
  unit: Unit;
  isWire: boolean;
  coilLength: number | null;
  sellRate: number;
  coilRate: number | null;
  mrp: number | null;
  minStock: number;
  buyRate: number | null;
  coilBuyRate: number | null;
};

export function useSaveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (f: ItemForm) =>
      must<string>(
        supabase.rpc('save_item', {
          p_id: f.id,
          p_name: f.name,
          p_brand: f.brand,
          p_size: f.size,
          p_category: f.category,
          p_unit: f.unit,
          p_is_wire: f.isWire,
          p_coil_length_m: f.coilLength,
          p_sell_rate: f.sellRate,
          p_coil_rate: f.coilRate,
          p_mrp: f.mrp,
          p_min_stock: f.minStock,
          p_buy_rate: f.buyRate,
          p_coil_buy_rate: f.coilBuyRate,
        }),
      ),
    onSuccess: (_id, f) => {
      qc.invalidateQueries({ queryKey: ['items'] });
      qc.invalidateQueries({ queryKey: ['item_costs'] });
      if (f.id) qc.invalidateQueries({ queryKey: ['rate_history', f.id] });
    },
  });
}

export function useSetItemActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; active: boolean }) => {
      const { error } = await supabase.from('items').update({ is_active: v.active }).eq('id', v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['items'] }),
  });
}

// ── Members ──────────────────────────────────────────────────
export function useMembers() {
  const { role } = useRole();
  return useQuery({
    queryKey: ['members'],
    enabled: role === 'owner',
    queryFn: () =>
      must<Member[]>(supabase.from('members').select('*').is('removed_at', null).order('role', { ascending: false }).order('added_at')),
  });
}

function memberMutation<V>(fn: (v: V) => PromiseLike<{ data: unknown; error: unknown }>) {
  return function useIt() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: (v: V) => must(fn(v)),
      onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] }),
    });
  };
}
export const useAddHelper = memberMutation((v: { email: string; name: string }) =>
  supabase.rpc('add_helper', { p_email: v.email, p_name: v.name }),
);
export const useRemoveHelper = memberMutation((id: string) => supabase.rpc('remove_helper', { p_member_id: id }));
export const useTransferOwner = memberMutation((id: string) => supabase.rpc('transfer_owner', { p_member_id: id }));
