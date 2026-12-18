-- Shop Hisaab — explicit table rights for the signed-in app.
-- This Supabase project does not grant table rights to API roles automatically,
-- so every right the app needs is listed here. Row Level Security still limits
-- everything to the shop owner (is_shop_user()); anon gets nothing.

grant usage on schema public to authenticated;

-- Day-to-day entries: read, add, and update (updates are only voiding / editing
-- details; the triggers refuse anything else). No DELETE anywhere.
grant select, insert, update on
  app_settings, employees, salary_terms, leaves, upad_entries, salary_adjustments
to authenticated;

-- Settled months and closed years are written only by settle_month / close_year.
grant select on salary_records, year_closings to authenticated;
grant update (paid_on, payment_mode) on salary_records to authenticated;

grant select on employee_overview to authenticated;

-- app_users stays closed: only is_shop_user() and claim_shop() (security definer) read it.
revoke all on app_users from anon, authenticated;
revoke all on all tables in schema public from anon;
