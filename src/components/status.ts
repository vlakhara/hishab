import { C } from './ui';
import { showDate, showMonth } from '@/lib/format';
import type { MonthRow } from '@/lib/types';

/** Short status line for a karigar's month. */
export function statusLabel(r: MonthRow): { text: string; color: string } {
  switch (r.status) {
    case 'settled':
      return r.paid_on
        ? { text: `✓ Paid ${showDate(r.paid_on)}`, color: C.green }
        : { text: 'Settled · not paid yet', color: C.amber };
    case 'open':
      return { text: 'Open · tap to settle', color: C.primary };
    case 'waiting':
      return { text: `Settle ${showMonth(r.next_month)} first`, color: C.sub };
    case 'future':
      return { text: 'Month not started', color: C.sub };
    default:
      return { text: '', color: C.sub };
  }
}
