export type Role = 'owner' | 'helper';

export type Member = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  user_id: string | null;
  added_at: string;
  removed_at: string | null;
};

export const UNITS = ['pcs', 'box', 'packet', 'set', 'pair', 'metre', 'roll', 'kg', 'litre'] as const;
export type Unit = (typeof UNITS)[number];

export type Item = {
  id: string;
  name: string;
  brand: string | null;
  size: string | null;
  category: string | null;
  unit: Unit;
  is_wire: boolean;
  coil_length_m: string | null;
  sell_rate: string;
  coil_rate: string | null;
  mrp: string | null;
  min_stock: string;
  is_active: boolean;
  updated_at: string;
};

/** Owner only: the database refuses this table to helpers. */
export type ItemCost = { item_id: string; buy_rate: string; coil_buy_rate: string | null };

export type RateChange = {
  id: number;
  field: 'sell_rate' | 'coil_rate' | 'mrp' | 'buy_rate' | 'coil_buy_rate';
  old_value: string | null;
  new_value: string | null;
  changed_at: string;
};
