// Dukaan stage 1: members, roles, items, hidden buying rates. In-memory Postgres (PGlite).
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'fs';

const db = new PGlite();
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
-- like the live project: no automatic rights for API roles
`);
const dir = new URL('../migrations/', import.meta.url);
try {
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  }
} catch (e) { console.log('MIGRATION ERROR:', e.message, e.where ?? ''); process.exit(1); }

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok   ', name); } else { fail++; console.log('  FAIL ', name, extra); } };

const U = { papa: '11111111-1111-1111-1111-111111111111', ravi: '22222222-2222-2222-2222-222222222222',
            stranger: '33333333-3333-3333-3333-333333333333', fake: '44444444-4444-4444-4444-444444444444' };
const EMAIL = { papa: 'papa@gmail.com', ravi: 'ravi@gmail.com', stranger: 'x@gmail.com', fake: 'ravi@gmail.com' };
await db.exec(`insert into auth.users values ${Object.values(U).map((u) => `('${u}')`).join(',')}`);

async function as(who, sql, provider = 'google') {
  const claims = JSON.stringify({ sub: U[who], email: EMAIL[who], app_metadata: { provider } });
  await db.exec(`set role authenticated;
    select set_config('request.jwt.claim.sub','${U[who]}',false), set_config('request.jwt.claims','${claims}',false);`);
  try { return await db.query(sql); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claims','',false);`); }
}
async function anon(sql) {
  await db.exec('set role anon');
  try { return await db.query(sql); } finally { await db.exec('reset role'); }
}
async function err(name, fn, frag) {
  try { await fn(); ok(name, false, '→ no error'); }
  catch (e) { ok(`${name} (${e.message})`, !frag || e.message.includes(frag), '→ wrong error'); }
}
const one = async (who, sql) => (await as(who, sql)).rows[0];

// ── Joining ──
ok('email sign-in (not Google) cannot join', (await as('papa', 'select join_shop() r', 'email')).rows[0].r === null);
ok('first Google account becomes owner', (await one('papa', 'select join_shop() r')).r === 'owner');
ok('owner joining again stays owner', (await one('papa', 'select join_shop() r')).r === 'owner');
ok('stranger is refused', (await one('stranger', 'select join_shop() r')).r === null);
ok('helper not added yet is refused', (await one('ravi', 'select join_shop() r')).r === null);

await err('helper cannot add helpers', () => as('ravi', `select add_helper('z@gmail.com')`), 'Only the owner');
await err('bad email refused', () => as('papa', `select add_helper('not an email')`), 'valid Gmail');
const raviId = (await one('papa', `select add_helper('  Ravi@Gmail.com ', 'Ravi') id`)).id;
await err('same Gmail twice refused', () => as('papa', `select add_helper('ravi@gmail.com')`), 'already added');
ok('added helper joins as helper', (await one('ravi', 'select join_shop() r')).r === 'helper');
ok('second account with same email cannot take the seat', (await one('fake', 'select join_shop() r')).r === null);

// ── Items ──
const save = (who, id, o = {}) => as(who, `select save_item(${id ? `'${id}'` : 'null'}, '${o.name ?? 'Switch 6A'}', '${o.brand ?? 'Anchor'}',
  '${o.size ?? ''}', 'Switches', '${o.unit ?? 'pcs'}', ${o.wire ?? false}, ${o.coil ?? 'null'}, ${o.sell ?? 25},
  ${o.coilRate ?? 'null'}, ${o.mrp ?? 'null'}, ${o.min ?? 10}, ${o.buy ?? 18}, ${o.coilBuy ?? 'null'}) id`);

await err('helper cannot add items', () => save('ravi', null), 'Only the owner');
const sw = (await save('papa', null)).rows[0].id;
const wire = (await save('papa', null, { name: 'Wire 1.5 sq mm', brand: 'Polycab', unit: 'pcs', wire: true, coil: 90,
  sell: 22, coilRate: 1850, buy: 17, coilBuy: 1500 })).rows[0].id;
const w = await one('papa', `select * from items where id='${wire}'`);
ok('wire is stored in metres', w.unit === 'metre' && Number(w.coil_length_m) === 90 && Number(w.coil_rate) === 1850);
await err('wire without coil length refused', () => save('papa', null, { name: 'Wire 2.5', wire: true, coilRate: 2800 }), 'check');
await err('duplicate item refused', () => save('papa', null), 'already exists');
await err('negative rate refused', () => save('papa', null, { name: 'Bulb', sell: -1 }), 'check');

// Helper view
ok('helper sees items and selling rate', Number((await one('ravi', `select sell_rate from items where id='${sw}'`)).sell_rate) === 25);
ok('helper sees NO buying rates', (await as('ravi', 'select * from item_costs')).rows.length === 0);
await err('helper cannot write buying rate', () => as('ravi', `insert into item_costs values ('${sw}', 1)`), 'row-level security');
ok('helper update of items changes nothing', (await as('ravi', `update items set sell_rate = 1 where id='${sw}' returning id`)).rows.length === 0);
await err('helper cannot delete items', () => as('ravi', `delete from items where id='${sw}'`), 'permission denied');
ok('owner sees buying rate', Number((await one('papa', `select buy_rate from item_costs where item_id='${sw}'`)).buy_rate) === 18);
ok('helper sees only own member row', (await as('ravi', 'select * from members')).rows.length === 1);
ok('owner sees all members', (await as('papa', 'select * from members')).rows.length === 2);

// Stranger + anon
ok('stranger sees no items', (await as('stranger', 'select * from items')).rows.length === 0);
await err('anon cannot read items', () => anon('select * from items'), 'permission denied');
await err('anon cannot call join_shop', () => anon('select join_shop()'), 'permission denied');

// Rate history
await save('papa', sw, { sell: 28, buy: 20 });
const hist = (await as('papa', `select field from rate_history where item_id='${sw}' order by field`)).rows.map((r) => r.field);
ok('rate changes logged (sell + buy)', hist.join() === 'buy_rate,sell_rate', hist.join());
const hHelper = (await as('ravi', `select field from rate_history where item_id='${sw}'`)).rows.map((r) => r.field);
ok('helper history hides buy rate', hHelper.join() === 'sell_rate', hHelper.join());

// Remove + transfer
await err('cannot transfer to helper who has not... (fake id)', () => as('papa', `select transfer_owner(gen_random_uuid())`), 'not signed in');
await as('papa', `select transfer_owner('${raviId}')`);
ok('after transfer Ravi is owner', (await one('ravi', 'select my_role() r')).r === 'owner');
ok('after transfer Papa is helper', (await one('papa', 'select my_role() r')).r === 'helper');
await as('ravi', `select transfer_owner((select id from members where email='papa@gmail.com' and removed_at is null))`);
ok('transferred back', (await one('papa', 'select my_role() r')).r === 'owner');
await as('papa', `select remove_helper('${raviId}')`);
ok('removed helper loses access at once', (await as('ravi', 'select * from items')).rows.length === 0);
ok('removed helper cannot rejoin', (await one('ravi', 'select join_shop() r')).r === null);
await as('papa', `select add_helper('ravi@gmail.com')`);
ok('re-added helper can join again', (await one('ravi', 'select join_shop() r')).r === 'helper');
await err('owner cannot be removed as helper', () => as('papa', `select remove_helper((select id from members where role='owner'))`), 'not found');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
