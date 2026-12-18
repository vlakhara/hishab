import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'fs';

const db = new PGlite();
const stub = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema public to anon, authenticated;
-- like this Supabase project: no automatic table rights for API roles
`;
await db.exec(stub);
try { for (const f of ['0001_init.sql', '0002_claim_shop.sql', '0003_settle.sql', '0004_year.sql', '0005_grants.sql']) {
  await db.exec(readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
} } catch (e) { console.log('MIGRATION ERROR:', e.message, e.where ?? ''); process.exit(1); }
console.log('migration OK');

let pass = 0, fail = 0;
async function expectOk(name, sql) {
  try { await db.exec(sql); pass++; console.log('  ok   ', name); }
  catch (e) { fail++; console.log('  FAIL ', name, '→', e.message); }
}
async function expectErr(name, sql, frag) {
  try { await db.exec(sql); fail++; console.log('  FAIL ', name, '→ no error'); }
  catch (e) {
    if (frag && !e.message.includes(frag)) { fail++; console.log('  FAIL ', name, '→ wrong error:', e.message); }
    else { pass++; console.log('  ok   ', name, '(', e.message, ')'); }
  }
}
const E = "'11111111-1111-1111-1111-111111111111'";
const U = "'99999999-9999-9999-9999-999999999999'";

await expectOk('add employee', `insert into employees (id,name,joining_date) values (${E},'Ramesh','2026-01-10')`);
await expectOk('salary term', `insert into salary_terms (employee_id,effective_month,monthly_salary) values (${E},'2026-01-01',15000)`);
await expectErr('term not 1st of month', `insert into salary_terms (employee_id,effective_month,monthly_salary) values (${E},'2026-02-05',16000)`);
await expectOk('leave', `insert into leaves (employee_id,leave_date,day_part,is_paid) values (${E},'2026-02-03','full',false)`);
await expectErr('duplicate leave same day', `insert into leaves (employee_id,leave_date,day_part,is_paid) values (${E},'2026-02-03','half',true)`, 'duplicate');
await expectErr('leave before joining', `insert into leaves (employee_id,leave_date,day_part,is_paid) values (${E},'2026-01-05','full',false)`, 'outside');
await expectErr('edit leave', `update leaves set is_paid = true where employee_id=${E}`, 'cannot be edited');
await expectOk('void leave', `update leaves set voided_at=now(), void_reason='typo' where employee_id=${E}`);
await expectOk('re-add leave after void', `insert into leaves (employee_id,leave_date,day_part,is_paid) values (${E},'2026-02-03','half',true)`);
await expectErr('delete leave', `delete from leaves where employee_id=${E}`, 'cannot be deleted');
await expectOk('opening balance', `insert into upad_entries (employee_id,entry_date,kind,amount) values (${E},'2026-01-10','opening_balance',20000)`);
await expectErr('second opening balance', `insert into upad_entries (employee_id,entry_date,kind,amount) values (${E},'2026-01-10','opening_balance',100)`, 'duplicate');
await expectOk('upad given', `insert into upad_entries (employee_id,entry_date,kind,amount,recover_this_month) values (${E},'2026-02-04','given',2000,true)`);
await expectOk('cash return', `insert into upad_entries (employee_id,entry_date,kind,amount) values (${E},'2026-02-06','cash_return',1000)`);
await expectErr('cash return > outstanding', `insert into upad_entries (employee_id,entry_date,kind,amount) values (${E},'2026-02-06','cash_return',999999)`, 'more than');
await expectErr('direct salary recovery blocked', `insert into salary_records (id,employee_id,month,monthly_salary,days_in_month,days_employed,earned,day_rate,day_rate_rule,unpaid_days,leave_deduction,adjustments_total,upad_deduction,upad_outstanding_after,net_payable) values ('22222222-2222-2222-2222-222222222222',${E},'2026-01-01',15000,31,22,10645,500,'÷30',0,0,0,0,21000,10645);
  insert into upad_entries (employee_id,entry_date,kind,amount,salary_record_id) values (${E},'2026-01-31','salary_recovery',100,'22222222-2222-2222-2222-222222222222')`, 'only when a month is settled');
// simulate settled Jan (as superuser, like the settle RPC will)
await expectOk('settled record (superuser)', `insert into salary_records (id,employee_id,month,monthly_salary,days_in_month,days_employed,earned,day_rate,day_rate_rule,unpaid_days,leave_deduction,adjustments_total,upad_deduction,upad_outstanding_after,net_payable) values ('22222222-2222-2222-2222-222222222222',${E},'2026-01-01',15000,31,22,10645,500,'÷30',0,0,0,0,21000,10645)`);
await expectOk('recovery inside settle', `begin; set local shop.in_settle = 'on'; insert into upad_entries (employee_id,entry_date,kind,amount,salary_record_id) values (${E},'2026-01-31','salary_recovery',100,'22222222-2222-2222-2222-222222222222'); commit;`);
await expectErr('void a salary recovery', `update upad_entries set voided_at=now() where kind='salary_recovery'`, 'cannot be voided');
await expectErr('upad in settled month', `insert into upad_entries (employee_id,entry_date,kind,amount) values (${E},'2026-01-20','given',500)`, 'already settled');
await expectErr('adjustment in settled month', `insert into salary_adjustments (employee_id,month,amount,note) values (${E},'2026-01-01',500,'bonus')`, 'already settled');
await expectOk('adjustment open month', `insert into salary_adjustments (employee_id,month,amount,note) values (${E},'2026-02-01',-300,'broken tool')`);
await expectErr('salary term into settled month', `insert into salary_terms (employee_id,effective_month,monthly_salary) values (${E},'2026-01-01',16000)`, 'already settled');
await expectErr('change used term', `update salary_terms set monthly_salary=1 where employee_id=${E}`, 'already used');
await expectOk('raise from Feb', `insert into salary_terms (employee_id,effective_month,monthly_salary) values (${E},'2026-02-01',16000)`);
await expectErr('edit settled record', `update salary_records set net_payable=1`, 'only be marked paid');
await expectOk('mark paid', `update salary_records set paid_on='2026-02-01', payment_mode='cash'`);
await expectErr('mark paid twice', `update salary_records set paid_on='2026-02-02', payment_mode='upi'`, 'already marked paid');
await expectErr('delete record', `delete from salary_records`, 'cannot be deleted');
await expectErr('delete employee', `delete from employees`, 'cannot be deleted');
await expectErr('inactive without left_on', `update employees set is_active=false`);
await expectOk('deactivate', `update employees set is_active=false, left_on='2026-03-15'`);
await expectOk('overview view', `select * from employee_overview`);
const ov = await db.query(`select name, current_salary, upad_outstanding from employee_overview`);
console.log('  overview:', ov.rows);

// RLS
await db.exec(`insert into auth.users values (${U}), ('88888888-8888-8888-8888-888888888888')`);
await expectErr('anon cannot read', `set role anon; select * from employees;`, 'permission denied');
await db.exec('reset role');
const cnt = async (sub) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${sub}', false);`);
  const r = await db.query('select count(*)::int n from employees'); await db.exec('reset role'); return r.rows[0].n;
};
console.log('  stranger sees employees:', await cnt('88888888-8888-8888-8888-888888888888'));
await db.exec(`insert into app_users (user_id) values (${U})`);
console.log('  shop user sees employees:', await cnt('99999999-9999-9999-9999-999999999999'));
await expectErr('shop user cannot delete', `set role authenticated; select set_config('request.jwt.claim.sub','99999999-9999-9999-9999-999999999999',false); delete from leaves;`, 'permission denied');
await db.exec('reset role');
await expectErr('shop user cannot insert salary_records', `set role authenticated; select set_config('request.jwt.claim.sub','99999999-9999-9999-9999-999999999999',false); insert into salary_records (employee_id,month,monthly_salary,days_in_month,days_employed,earned,day_rate,day_rate_rule,unpaid_days,leave_deduction,adjustments_total,upad_deduction,upad_outstanding_after,net_payable) values (${E},'2026-03-01',1,1,1,1,1,'x',0,0,0,0,0,1);`, 'permission denied');
await db.exec('reset role');
await expectErr('shop user cannot add self to app_users', `set role authenticated; select set_config('request.jwt.claim.sub','88888888-8888-8888-8888-888888888888',false); insert into app_users (user_id) values ('88888888-8888-8888-8888-888888888888');`, 'permission denied');
await db.exec('reset role');

// claim_shop: first real account wins, nobody else
await db.exec('delete from app_users');
await db.exec(`insert into auth.users values ('77777777-7777-7777-7777-777777777777')`);
const claim = async (sub, anon = false, provider = 'google') => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${sub}',false);
    select set_config('request.jwt.claims','{"email":"x@gmail.com","is_anonymous":${anon},"app_metadata":{"provider":"${provider}"}}',false);`);
  const r = await db.query('select claim_shop() ok'); await db.exec('reset role'); return r.rows[0].ok;
};
const check = (name, got, want) => { if (got === want) { pass++; console.log('  ok   ', name); } else { fail++; console.log('  FAIL ', name, got); } };
check('anonymous user cannot claim', await claim('88888888-8888-8888-8888-888888888888', true), false);
check('email account cannot claim', await claim('77777777-7777-7777-7777-777777777777', false, 'email'), false);
check('first google account claims', await claim('99999999-9999-9999-9999-999999999999'), true);
check('same account again ok', await claim('99999999-9999-9999-9999-999999999999'), true);
check('second account refused', await claim('77777777-7777-7777-7777-777777777777'), false);
check('owner email stored', (await db.query('select email from app_users')).rows[0]?.email, 'x@gmail.com');
await expectErr('anon cannot call claim', `set role anon; select claim_shop();`, 'permission denied');
await db.exec('reset role');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
