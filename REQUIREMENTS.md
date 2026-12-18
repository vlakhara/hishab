# Shop Hisaab — agreed rules

Decided with the owner's son, 18/12/2026. Every calculation follows these rules; change them only after discussing.

## Leaves (રજા)
- Paid / Unpaid is chosen **by hand on every leave**. No free-leave quota.
- No weekly off and no holiday list: only days entered as leave count.
- One active leave per employee per day (full or half).
- Unpaid day rate = **monthly salary ÷ 30** by default. One shop-wide setting (Settings):
  - ÷ a fixed number (default 30), or
  - ÷ days in that month.
- Unpaid half day = half the day rate.
- Leaves are never deleted or edited — a wrong entry is voided (with a reason) and re-entered.

## Upad (ઉપાડ)
- A ledger of entries: **given**, **opening balance** (old paper-book balance, one per employee), **salary recovery**, **cash return**.
- Outstanding = given + opening − salary recoveries − cash returns. It can never go below ₹0.
- "Deduct from salary" tick = recover in this month's salary. At settlement the app suggests the amount; Papa may change it (partial recovery allowed).
- Recovery is capped at that month's salary (net pay never below ₹0); the rest stays outstanding.
- Employees may return upad in cash.
- Entries are never deleted. A salary recovery can never be voided.
- Real case: two helpers' upad is larger than their salary, so they take no salary. Their months settle with upad cut = full salary, net ₹0, and the outstanding upad goes down each month.

## Salary (પગાર)
- Salary is versioned: a change applies from the **1st of a chosen month**. Settled months keep their snapshot.
- Joining / leaving mid-month: pay only for days employed (days employed ÷ days in month).
- Other adjustments: one free **+/− amount with a note**, per month.
- Rounding: calculations keep paise; **only net pay is rounded to ₹1**.
- Net = earned − unpaid-leave cut + adjustments − upad recovery (never below 0).
- **One payment per month**, in full: "Mark paid" with date and cash/UPI/bank, once.
- A settled month is locked. A mistake is fixed with an adjustment in the next month.
- Months are settled in order (no gaps), starting from the **"Hisaab starts from" month** in Settings (or the joining month if later). Earlier months stay in the paper book. That start month locks once any month is settled.
- Unpaid-leave cut is never more than that month's pagar (e.g. ÷ 30 in a 31-day month with every day unpaid).
- Upad cut **suggested** at settlement = upad entries ticked "cut from this month's pagar" dated in that month (capped). Papa can pick No cut / Ticked / Cut all, or type any amount.
- A month can be settled from its 1st day (not future months). Mark paid: date not before the month starts.
- After a month is settled, the joining date cannot change, and a last working day cannot fall inside a settled month.

## Year
- Accounting year = **January–December**.
- A year closes only when all its months are settled; the closing snapshot is permanent.
- Outstanding upad simply continues in the ledger (shown as opening upad of the next year).
- Year screen (Hisaab → 📅 Year) shows per karigar: months settled of months due, pagar earned, raja cut, +/−, upad cut, net, paid / still to pay, upad given / returned / baaki at 31 Dec.
- Unpaid months do **not** block closing; they show as "still to pay" and can still be marked paid after closing.
- After closing, nothing dated in that year can be added or voided.

## App
- English screens with Gujarati terms (Karigar, Upad ઉપાડ, Raja રજા, Pagar પગાર, Hisaab).
- ₹ in Indian grouping (₹1,25,000); dates DD/MM/YYYY.
- Only Papa's phone. One-time "Continue with Google" on first launch; the first Google account owns the shop. Never asked again.
- Installed as an APK (built by GitHub Actions). No Play Store.
- Not in scope: login screens, employee login, Excel/PDF export, subscriptions.

## Known limits / later
- "Make active again" is for undoing a mistaken deactivation. Rehiring someone after a long gap needs employment periods — not built yet.

## Build stages
1. ✅ Project, database schema + security, setup screen, employees (add/edit/deactivate/salary change), settings.
2. ✅ Leaves + upad screens (add, history, cancel), Home quick buttons + leave count.
3. ✅ Monthly calculation (in the database), month view, settle, mark paid.
4. ✅ Year summary + close year; Home: pagar due (settled, not paid) and past months not settled.
5. ✅ Polish + APK setup (icon હિસાબ ₹, splash, refresh on reopen, APK built by GitHub Actions, signed with the shop key kept outside the repo).

- Screens use plain English only (Helper, Leave, Advance, Salary); no Gujarati on screen (18 Dec 2026).
