-- Dukaan — stage 1: members (owner + helpers) and the rate list.
-- Security: every table has RLS; anon gets nothing; helpers can never read buying rates
-- (they live in item_costs, readable by the owner only).

-- ── Members ──────────────────────────────────────────────────
create table members (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (email = lower(trim(email)) and email like '%_@_%._%'),
  name       text check (name is null or length(trim(name)) between 1 and 60),
  role       text not null check (role in ('owner', 'helper')),
  user_id    uuid unique references auth.users (id),
  added_at   timestamptz not null default now(),
  removed_at timestamptz
);
create unique index members_active_email on members (email) where removed_at is null;
create unique index members_one_owner on members ((true)) where role = 'owner' and removed_at is null;

create function my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from members where user_id = auth.uid() and removed_at is null
$$;
create function is_member() returns boolean language sql stable as $$ select my_role() is not null $$;
create function is_owner() returns boolean language sql stable as $$ select coalesce(my_role() = 'owner', false) $$;

/**
 * Called once after Google sign-in. Returns 'owner', 'helper' or null (not allowed).
 * The very first Google account becomes the owner; later accounts get in only if the
 * owner added their Gmail.
 */
create function join_shop() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(trim(auth.jwt() ->> 'email'));
  v_role  text;
begin
  if v_uid is null or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'google' or v_email is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(4242);

  select role into v_role from members where user_id = v_uid and removed_at is null;
  if found then return v_role; end if;

  if not exists (select 1 from members where role = 'owner' and removed_at is null) then
    insert into members (email, role, user_id) values (v_email, 'owner', v_uid);
    return 'owner';
  end if;

  update members set user_id = v_uid
   where email = v_email and removed_at is null and user_id is null
   returning role into v_role;
  return v_role;  -- null when this Gmail was never added
end $$;

create function add_helper(p_email text, p_name text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_email text := lower(trim(p_email));
begin
  if not is_owner() then raise exception 'Only the owner can add helpers.'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid Gmail address.';
  end if;
  if exists (select 1 from members where email = v_email and removed_at is null) then
    raise exception '% is already added.', v_email;
  end if;
  insert into members (email, name, role) values (v_email, nullif(trim(p_name), ''), 'helper') returning id into v_id;
  return v_id;
end $$;

create function remove_helper(p_member_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only the owner can remove helpers.'; end if;
  update members set removed_at = now(), user_id = null
   where id = p_member_id and role = 'helper' and removed_at is null;
  if not found then raise exception 'Helper not found.'; end if;
end $$;

/** Hand the owner role to a helper who has already signed in; the old owner becomes a helper. */
create function transfer_owner(p_member_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid;
begin
  if not is_owner() then raise exception 'Only the owner can do this.'; end if;
  if not exists (select 1 from members where id = p_member_id and role = 'helper'
                   and removed_at is null and user_id is not null) then
    raise exception 'That helper has not signed in yet.';
  end if;
  update members set role = 'helper' where user_id = auth.uid() and removed_at is null returning id into v_me;
  update members set role = 'owner' where id = p_member_id;
end $$;

-- ── Items (the rate list) ────────────────────────────────────
create table items (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) between 1 and 120),
  brand         text check (brand is null or length(brand) <= 60),
  size          text check (size is null or length(size) <= 60),
  category      text check (category is null or length(category) <= 40),
  unit          text not null default 'pcs' check (unit in ('pcs', 'box', 'packet', 'set', 'pair', 'metre', 'roll', 'kg', 'litre')),
  is_wire       boolean not null default false,
  coil_length_m numeric(8, 2) check (coil_length_m > 0),
  sell_rate     numeric(12, 2) not null check (sell_rate >= 0),    -- per unit; wire: per metre
  coil_rate     numeric(12, 2) check (coil_rate >= 0),              -- wire: price of a full coil
  mrp           numeric(12, 2) check (mrp >= 0),
  min_stock     numeric(12, 2) not null default 0 check (min_stock >= 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid(),
  check (not is_wire or (unit = 'metre' and coil_length_m is not null and coil_rate is not null)),
  check (is_wire or (coil_length_m is null and coil_rate is null))
);
create unique index items_unique_active on items (lower(trim(name)), lower(coalesce(trim(brand), '')), lower(coalesce(trim(size), '')))
  where is_active;

-- Buying rates: owner only.
create table item_costs (
  item_id       uuid primary key references items (id),
  buy_rate      numeric(12, 2) not null check (buy_rate >= 0),   -- per unit; wire: per metre
  coil_buy_rate numeric(12, 2) check (coil_buy_rate >= 0),
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid()
);

create table rate_history (
  id         bigint generated always as identity primary key,
  item_id    uuid not null references items (id),
  field      text not null check (field in ('sell_rate', 'coil_rate', 'mrp', 'buy_rate', 'coil_buy_rate')),
  old_value  numeric(12, 2),
  new_value  numeric(12, 2),
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index rate_history_item on rate_history (item_id, changed_at desc);

create function log_item_rates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_table_name = 'items' then
    if new.sell_rate is distinct from old.sell_rate then
      insert into rate_history (item_id, field, old_value, new_value, changed_by) values (new.id, 'sell_rate', old.sell_rate, new.sell_rate, auth.uid());
    end if;
    if new.coil_rate is distinct from old.coil_rate then
      insert into rate_history (item_id, field, old_value, new_value, changed_by) values (new.id, 'coil_rate', old.coil_rate, new.coil_rate, auth.uid());
    end if;
    if new.mrp is distinct from old.mrp then
      insert into rate_history (item_id, field, old_value, new_value, changed_by) values (new.id, 'mrp', old.mrp, new.mrp, auth.uid());
    end if;
  else
    if new.item_id <> old.item_id then raise exception 'Cannot move a buying rate to another item.'; end if;
    if new.buy_rate is distinct from old.buy_rate then
      insert into rate_history (item_id, field, old_value, new_value, changed_by) values (new.item_id, 'buy_rate', old.buy_rate, new.buy_rate, auth.uid());
    end if;
    if new.coil_buy_rate is distinct from old.coil_buy_rate then
      insert into rate_history (item_id, field, old_value, new_value, changed_by) values (new.item_id, 'coil_buy_rate', old.coil_buy_rate, new.coil_buy_rate, auth.uid());
    end if;
  end if;
  return new;
end $$;
create trigger items_rates before update on items for each row execute function log_item_rates();
create trigger item_costs_rates before update on item_costs for each row execute function log_item_rates();

/**
 * Add or edit an item and its buying rate in one go (owner only; runs with the caller's rights,
 * so RLS still applies). p_id null = new item. Returns the item id.
 */
create function save_item(
  p_id uuid, p_name text, p_brand text, p_size text, p_category text, p_unit text,
  p_is_wire boolean, p_coil_length_m numeric, p_sell_rate numeric, p_coil_rate numeric,
  p_mrp numeric, p_min_stock numeric, p_buy_rate numeric, p_coil_buy_rate numeric
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  if not is_owner() then raise exception 'Only the owner can change items and rates.'; end if;
  if p_id is null then
    insert into items (name, brand, size, category, unit, is_wire, coil_length_m, sell_rate, coil_rate, mrp, min_stock)
    values (trim(p_name), nullif(trim(p_brand), ''), nullif(trim(p_size), ''), nullif(trim(p_category), ''),
            case when p_is_wire then 'metre' else p_unit end, p_is_wire,
            case when p_is_wire then p_coil_length_m end, p_sell_rate,
            case when p_is_wire then p_coil_rate end, p_mrp, coalesce(p_min_stock, 0))
    returning id into v_id;
  else
    update items set name = trim(p_name), brand = nullif(trim(p_brand), ''), size = nullif(trim(p_size), ''),
                     category = nullif(trim(p_category), ''), unit = case when p_is_wire then 'metre' else p_unit end,
                     is_wire = p_is_wire, coil_length_m = case when p_is_wire then p_coil_length_m end,
                     sell_rate = p_sell_rate, coil_rate = case when p_is_wire then p_coil_rate end,
                     mrp = p_mrp, min_stock = coalesce(p_min_stock, 0)
     where id = p_id
    returning id into v_id;
    if v_id is null then raise exception 'Item not found.'; end if;
  end if;
  if p_buy_rate is not null then
    insert into item_costs (item_id, buy_rate, coil_buy_rate)
    values (v_id, p_buy_rate, case when p_is_wire then p_coil_buy_rate end)
    on conflict (item_id) do update set buy_rate = excluded.buy_rate, coil_buy_rate = excluded.coil_buy_rate;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'An item with this name, brand and size already exists.';
end $$;

-- ── Row Level Security ───────────────────────────────────────
alter table members      enable row level security;
alter table items        enable row level security;
alter table item_costs   enable row level security;
alter table rate_history enable row level security;

create policy members_read on members for select to authenticated
  using (is_owner() or user_id = auth.uid());

create policy items_read  on items for select to authenticated using (is_member());
create policy items_add   on items for insert to authenticated with check (is_owner());
create policy items_edit  on items for update to authenticated using (is_owner()) with check (is_owner());

create policy costs_owner on item_costs for all to authenticated using (is_owner()) with check (is_owner());

create policy history_read on rate_history for select to authenticated
  using (is_owner() or (is_member() and field in ('sell_rate', 'coil_rate', 'mrp')));

-- ── Rights (this project grants nothing by default) ─────────
revoke all on members, items, item_costs, rate_history from anon, authenticated;
grant usage on schema public to authenticated;
grant select on members, items, rate_history to authenticated;
grant insert, update on items to authenticated;
grant select, insert, update on item_costs to authenticated;

revoke execute on function my_role(), is_member(), is_owner(), join_shop(), add_helper(text, text),
  remove_helper(uuid), transfer_owner(uuid), log_item_rates(),
  save_item(uuid, text, text, text, text, text, boolean, numeric, numeric, numeric, numeric, numeric, numeric, numeric)
  from public, anon;
grant execute on function my_role(), is_member(), is_owner(), join_shop(), add_helper(text, text),
  remove_helper(uuid), transfer_owner(uuid),
  save_item(uuid, text, text, text, text, text, boolean, numeric, numeric, numeric, numeric, numeric, numeric, numeric)
  to authenticated;
