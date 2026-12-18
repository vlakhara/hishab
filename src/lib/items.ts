import { rupees } from './format';
import type { Item } from './types';

export const UNIT_SHORT: Record<string, string> = {
  pcs: 'pc', box: 'box', packet: 'pkt', set: 'set', pair: 'pair', metre: 'm', roll: 'roll', kg: 'kg', litre: 'L',
};

export function itemSub(i: Item): string {
  return [i.brand, i.size, i.category].filter(Boolean).join(' · ');
}

/** "₹22/m · ₹1,850/coil" for wire, "₹25/pc" otherwise. */
export function rateText(i: Item): string {
  const per = `${rupees(i.sell_rate)}/${UNIT_SHORT[i.unit] ?? i.unit}`;
  return i.is_wire && i.coil_rate ? `${per} · ${rupees(i.coil_rate)}/coil` : per;
}

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9.\s]/g, ' ');
}

/** Every typed word must appear somewhere in name, brand, size or category. "1.5 poly" finds Polycab 1.5 sq mm. */
export function searchItems(items: Item[], query: string): Item[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((i) => {
    const hay = norm(`${i.name} ${i.brand ?? ''} ${i.size ?? ''} ${i.category ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}
