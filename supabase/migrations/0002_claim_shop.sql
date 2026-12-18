-- One-time Google sign-in: the FIRST Google account that signs in on Papa's
-- phone becomes the shop owner. Every later account sees nothing.
-- To add another phone later, insert its user id into app_users from the SQL editor.

alter table app_users add column if not exists email text;

create or replace function claim_shop() returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_anon boolean := coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
  v_provider text := auth.jwt() -> 'app_metadata' ->> 'provider';
begin
  -- only a real Google sign-in can own the shop (no anonymous or email accounts)
  if v_uid is null or v_anon or coalesce(v_provider, '') <> 'google' then
    return false;
  end if;
  if exists (select 1 from app_users where user_id = v_uid) then
    return true;
  end if;
  -- serialize concurrent first sign-ins
  lock table app_users in exclusive mode;
  if not exists (select 1 from app_users) then
    insert into app_users (user_id, label, email)
    values (v_uid, 'Papa (first sign-in)', auth.jwt() ->> 'email');
    return true;
  end if;
  return false;
end $$;

revoke execute on function claim_shop() from public, anon;
grant execute on function claim_shop() to authenticated;
