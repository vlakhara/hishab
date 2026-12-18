// Stage 3: monthly calculation + settle. Runs all migrations in an in-memory Postgres.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'fs';

const db = new PGlite();
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema public to anon, authenticated;
-- like this Supabase project: no automatic table rights for API roles
`);
try {
  for (const f of ['0001_init.sql', '0002_claim_shop.sql', '0003_settle.sql', '0004_year.sql', '0005_grants.sql']) {
    await db.exec(readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
  }
} catch (e) { console.log('MIGRATION ERROR:', e.message, e.where ?? ''); process.exit(1); }
console.log('migration OK');

const SHOP = '99999999-9999-9999-9999-999999999999';
const OTHER = '88888888-8888-8888-8888-888888888888';
await db.exec(`insert into auth.users values ('${SHOP}'), ('${OTHER}'); insert into app_users (user_id) values ('${SHOP}');`);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok   ', name); } else { fail++; console.log('  FAIL ', name, extra); } };
async function as(user, sql) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);
  try { return await db.query(sql); } finally { await db.exec('reset role'); }
}
async function err(name, user, sql, frag) {
  try { await (user ? as(user, sql) : db.query(sql)); ok(name, false, '→ no error'); }
  catch (e) { ok(name + ` (${e.message})`, !frag || e.message.includes(frag), '→ wrong error: ' + e.message); }
}
const settle = (emp, month, cut = 0, adj = 0, note = null) =>
  as(SHOP, `select settle_month('${emp}', '${month}', ${cut}, ${adj}, ${note ? `'${note}'` : 'null'}) id`);
const rec = async (emp, month) =>
  (await db.query(`select * from salary_records where employee_id='${emp}' and month='${month}'`)).rows[0];
const row = async (month, emp) =>
  (await as(SHOP, `select * from month_hisaab('${month}') where employee_id='${emp}'`)).rows[0];
const n = (v) => Number(v);

await db.exec(`update app_settings set books_start_month = '2026-10-01'`);

// A: old karigar, ₹15,000, books start Oct 2026
const A = (await db.query(`select add_employee('Ramesh', null, '2020-05-01', 15000) id`)).rows[0].id;
// B: helper who joined mid-Nov, ₹9,000, ₹50,000 old upad
const B = (await db.query(`select add_employee('Kalu', null, '2026-11-12', 9000, 50000, '2026-11-12') id`)).rows[0].id;

await db.exec(`
  insert into leaves (employee_id, leave_date, day_part, is_paid) values
    ('${A}','2026-10-03','full',false), ('${A}','2026-10-04','half',false), ('${A}','2026-10-05','full',true);
  insert into upad_entries (employee_id, entry_date, kind, amount, recover_this_month) values
    ('${A}','2026-10-10','given',2000,true), ('${A}','2026-10-12','given',1000,false);
`);

// Preview Oct for A
let r = await row('2026-10-01', A);
ok('A Oct is open', r.status === 'open', r.status);
ok('A Oct earned 15000', n(r.earned) === 15000, r.earned);
ok('A Oct unpaid 1.5 days', n(r.unpaid_days) === 1.5, r.unpaid_days);
ok('A Oct leave cut 750 (15000×1.5÷30)', n(r.leave_deduction) === 750, r.leave_deduction);
ok('A Oct suggested upad cut 2000 (ticked only)', n(r.upad_cut) === 2000, r.upad_cut);
ok('A Oct preview net 12250', n(r.net_payable) === 12250, r.net_payable);
ok('B not in Oct (joined Nov)', !(await row('2026-10-01', B)));

r = await row('2026-11-01', A);
ok('A Nov is waiting for Oct', r.status === 'waiting', r.status);
await err('A cannot skip Oct', SHOP, `select settle_month('${A}','2026-11-01',0,0,null)`, 'Settle Oct 2026 first');
await err('stranger cannot settle', OTHER, `select settle_month('${A}','2026-10-01',0,0,null)`, 'Not allowed');
try { await db.exec(`set role anon; select settle_month('${A}','2026-10-01',0,0,null)`); ok('anon cannot call settle', false); }
catch (e) { ok('anon cannot call settle', e.message.includes('permission denied'), e.message); }
await db.exec('reset role');
await err('+/− needs a note', SHOP, `select settle_month('${A}','2026-10-01',2000,500,null)`, 'note');
await err('cut more than outstanding', SHOP, `select settle_month('${A}','2026-10-01',3001,0,null)`, 'outstanding');
await err('cut more than pagar', SHOP, `select settle_month('${B}','2026-11-01',5700.01,0,null)`, 'pagar');
await err('minus more than pagar', SHOP, `select settle_month('${A}','2026-10-01',0,-20000,'x')`, 'more than the pagar');
ok('failed settle left no adjustment behind', n((await db.query(`select count(*) c from salary_adjustments`)).rows[0].c) === 0);

await settle(A, '2026-10-01', 2000, 500, 'Diwali');
let s = await rec(A, '2026-10-01');
ok('A Oct settled: net 15000−750+500−2000 = 12750', n(s.net_payable) === 12750, s.net_payable);
ok('A Oct upad after 1000', n(s.upad_outstanding_after) === 1000, s.upad_outstanding_after);
ok('A Oct snapshot rule ÷ 30', s.day_rate_rule === '÷ 30', s.day_rate_rule);
ok('recovery entry written', n((await db.query(`select amount from upad_entries where kind='salary_recovery' and employee_id='${A}'`)).rows[0].amount) === 2000);
ok('A outstanding now 1000', n((await db.query(`select upad_outstanding('${A}') v`)).rows[0].v) === 1000);
await err('settle Oct twice', SHOP, `select settle_month('${A}','2026-10-01',0,0,null)`, 'already settled');
await err('leave in settled Oct', null, `insert into leaves (employee_id, leave_date, day_part, is_paid) values ('${A}','2026-10-20','full',false)`, 'already settled');
r = await row('2026-10-01', A);
ok('month view shows settled snapshot', r.status === 'settled' && n(r.net_payable) === 12750 && n(r.upad_cut) === 2000);
ok('month view shows +/− 500', n(r.adjustments_total) === 500, r.adjustments_total);

// B: big upad helper, joined 12 Nov → 19 of 30 days
r = await row('2026-11-01', B);
ok('B Nov days 19', r.days_employed === 19, r.days_employed);
ok('B Nov earned 5700', n(r.earned) === 5700, r.earned);
ok('B Nov suggestion 0 (nothing ticked)', n(r.upad_cut) === 0, r.upad_cut);
await settle(B, '2026-11-01', 5700);
s = await rec(B, '2026-11-01');
ok('B Nov net 0 (whole pagar cut)', n(s.net_payable) === 0, s.net_payable);
ok('B upad after 44300', n(s.upad_outstanding_after) === 44300, s.upad_outstanding_after);

// A Nov with paise: half-day unpaid at ÷30 → 250; then ÷ days-in-month for Dec
await db.exec(`insert into leaves (employee_id, leave_date, day_part, is_paid) values ('${A}','2026-11-09','half',false)`);
await settle(A, '2026-11-01', 0);
ok('A Nov net 14750', n((await rec(A, '2026-11-01')).net_payable) === 14750);
await db.exec(`update app_settings set day_rate_mode = 'days_in_month';
  insert into leaves (employee_id, leave_date, day_part, is_paid) values ('${A}','2026-12-02','full',false)`);
r = await row('2026-12-01', A);
ok('A Dec ÷31: cut 483.87', n(r.leave_deduction) === 483.87, r.leave_deduction);
ok('A Dec net rounded to ₹1: 14516', n(r.net_payable) === 14516, r.net_payable);
ok('settled Oct keeps ÷ 30', (await rec(A, '2026-10-01')).day_rate_rule === '÷ 30');

// Future month, dates, settings locks
await err('future month', SHOP, `select settle_month('${A}','2027-01-01',0,0,null)`, 'not started');
r = await row('2027-01-01', A);
ok('Jan 2027 shows as future', r.status === 'future', r?.status);
await err('joining date locked after settle', null, `update employees set joining_date='2020-06-01' where id='${A}'`, 'joining date');
await err('last day inside a settled month', null, `update employees set is_active=false, left_on='2026-11-20' where id='${A}'`, 'already settled');
await db.exec(`update employees set is_active=false, left_on='2026-12-15' where id='${A}'`);
r = await row('2026-12-01', A);
ok('A leaves 15 Dec: 15 days, earned 7258.06', r.days_employed === 15 && n(r.earned) === 7258.06, `${r.days_employed} ${r.earned}`);
await err('start month locked after settle', null, `update app_settings set books_start_month='2026-09-01'`, 'start month');

// Mark paid
await err('paid before the month', SHOP, `update salary_records set paid_on='2026-09-30', payment_mode='cash' where employee_id='${A}' and month='2026-10-01'`, 'before the month');
await as(SHOP, `update salary_records set paid_on='2026-11-01', payment_mode='upi' where employee_id='${A}' and month='2026-10-01'`);
ok('marked paid', (await rec(A, '2026-10-01')).payment_mode === 'upi');
await err('paid twice', SHOP, `update salary_records set paid_on='2026-11-02', payment_mode='cash' where employee_id='${A}' and month='2026-10-01'`, 'already marked paid');
const stranger = await as(OTHER, `select count(*)::int c from month_hisaab('2026-10-01')`);
ok('stranger sees 0 rows', stranger.rows[0].c === 0, stranger.rows[0].c);

// ── Stage 4: Home numbers, year summary, close year ─────────
let h = (await as(SHOP, `select * from home_stats()`)).rows[0];
ok('home: pagar due 14750 (Nov A unpaid; B Nov is ₹0)', n(h.pagar_due) === 14750, h.pagar_due);
ok('home: 2 settled months unpaid', h.unpaid_months === 2, h.unpaid_months);
ok('home: no past month waiting', h.months_to_settle === 0, h.months_to_settle);
await err('close 2026 with Dec open', SHOP, `select close_year(2026)`, 'Kalu (1), Ramesh (1)');
await err('stranger cannot close', OTHER, `select close_year(2026)`, 'Not allowed');
await err('nothing to close in 2025', SHOP, `select close_year(2025)`, 'Nothing to close');
let y = (await as(SHOP, `select * from year_summary(2026) where employee_id='${A}'`)).rows[0];
ok('A 2026: 3 months due, 2 settled', y.months_due === 3 && y.months_settled === 2, `${y.months_due} ${y.months_settled}`);
await settle(A, '2026-12-01', 0);
await settle(B, '2026-12-01', 9000);
ok('B Dec net 0', n((await rec(B, '2026-12-01')).net_payable) === 0);
const closed = await as(SHOP, `select close_year(2026) n`);
ok('close 2026 → 2 karigar', closed.rows[0].n === 2, closed.rows[0].n);
y = (await as(SHOP, `select * from year_summary(2026) where employee_id='${A}'`)).rows[0];
ok('A 2026 closed', y.closed === true);
ok('A 2026 earned 37258.06', n(y.total_earned) === 37258.06, y.total_earned);
ok('A 2026 net 34274 (12750+14750+6774)', n(y.total_net_payable) === 34274, y.total_net_payable);
ok('A 2026 paid 12750, remaining 21524', n(y.total_paid) === 12750 && n(y.remaining_payable) === 21524, `${y.total_paid} ${y.remaining_payable}`);
ok('A 2026 upad given 3000, cut 2000, baaki 1000',
  n(y.total_upad_given) === 3000 && n(y.total_upad_recovered_salary) === 2000 && n(y.upad_outstanding_end) === 1000);
const yb = (await as(SHOP, `select * from year_summary(2026) where employee_id='${B}'`)).rows[0];
ok('B 2026 cut 14700, baaki 35300', n(yb.total_upad_recovered_salary) === 14700 && n(yb.upad_outstanding_end) === 35300,
  `${yb.total_upad_recovered_salary} ${yb.upad_outstanding_end}`);
await err('close twice', SHOP, `select close_year(2026)`, 'already closed');
await err('upad in closed year', null, `insert into upad_entries (employee_id, entry_date, kind, amount) values ('${B}','2026-12-20','cash_return',100)`, 'already settled');
await err('closing is permanent', null, `update year_closings set total_paid = 0`, 'cannot be changed');
await as(SHOP, `update salary_records set paid_on='2026-12-18', payment_mode='cash' where employee_id='${A}' and month='2026-11-01'`);
ok('marking an old month paid still works after closing', (await rec(A, '2026-11-01')).payment_mode === 'cash');
h = (await as(SHOP, `select * from home_stats()`)).rows[0];
ok('home: pagar due now 6774 (A Dec)', n(h.pagar_due) === 6774, h.pagar_due);

// ── The signed-in owner can use every table through the API role ──
for (const t of ['app_settings','employees','salary_terms','leaves','upad_entries','salary_adjustments','salary_records','year_closings','employee_overview']) {
  try { await as(SHOP, `select count(*) from ${t}`); ok(`owner can read ${t}`, true); }
  catch (e) { ok(`owner can read ${t}`, false, e.message); }
}
try { await as(SHOP, `insert into leaves (employee_id, leave_date, day_part, is_paid) values ('${B}','2027-01-05','half',true)`); ok('owner can add a leave', true); }
catch (e) { ok('owner can add a leave', false, e.message); }
try { await as(SHOP, `select * from app_users`); ok('owner cannot read app_users', false); }
catch (e) { ok('owner cannot read app_users', e.message.includes('permission denied'), e.message); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
