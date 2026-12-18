# Dukaan — rate list, stock, reorder and bills

Replaces Shop Hisaab in the same repo (vlakhara/hishab). Same Supabase project,
Google sign-in, APK build on GitHub Actions and signing key. Shop Hisaab stays in git history.

## Who uses it
- **Owner (Papa):** everything. Only he sees buying prices, changes items/rates,
  enters purchases, adds or removes helpers, sees reports.
- **Helpers:** each signs in with their own Gmail, only if Papa added it in Settings.
  They can: search items, see selling rates and stock, see the reorder list, make
  bills (any rate or discount allowed), record udhaar payments. Purchases and stock
  corrections are owner only.
- Enforced in the database (RLS + column rights), not just hidden in the app:
  a helper's phone can never fetch buying prices.

## 1. Rate list
- Item: name, brand, size/spec, category, unit (pcs / box / metre / coil…),
  selling rate, buying rate (owner only), min stock, optional MRP.
- Wire: stock kept in **metres**; each wire item has a coil length (usually 90 m),
  a coil price and a per-metre rate. Bills can sell coils or metres.
- Fast search by name/brand/size. Rate change history kept.
- First list: you send me photos of rate lists / the register; I read them, you
  check the list, I load it. After that items are added in the app.

## 2. Stock + reorder
- Full counts: opening stock entered once per item.
- Bills reduce stock; **purchases** (owner enters: supplier, items, qty, buying
  rate) add stock. Manual stock correction with a reason (owner only).
- **Reorder list** in the app: every item at or below its min stock. No sending.

## 3. Bills
- Customer: walk-in (no name) or saved customer (name, phone).
- Lines start at the **list rate**; anyone can change rate/qty or add a discount.
  Bill shows who made it; Papa can see list vs charged rate.
- Two kinds:
  - **Simple bill** (default).
  - **Bill of Supply** (when a customer asks for a "GST bill"): shop GSTIN,
    "Composition taxable person, not eligible to collect tax on supplies",
    own serial numbering, no GST columns. The shop is on the composition
    (lumpsum) scheme, so it cannot issue a tax invoice.
- Payment: cash / UPI / **udhaar** (full or part). Customer balance, later
  payments recorded. Bills are never deleted: cancel with a reason (stock goes back).
- Output: WhatsApp PDF; print on a 58 mm Bluetooth ESC/POS printer once bought.

## Questions still open (asked before the stage that needs them)
- Shop name, address, phone, GSTIN for the bill header (stage 3).
- App name and icon (stage 1).
- Bill number format, e.g. one series per kind, restarting every April? (stage 3)
- Old Shop Hisaab tables in Supabase: drop them (they hold no real data). I'll
  check they're empty and ask before dropping (stage 1).

## Build stages
1. Sign-in with owner + helpers, items/rate list with wire handling, search. Load first list from photos.
2. Stock: opening stock, purchases, corrections, reorder list.
3. Bills: simple + Bill of Supply, customers, udhaar, cancel, WhatsApp PDF.
4. Bluetooth printing (after the printer arrives), small reports (sales today/month, udhaar list).
