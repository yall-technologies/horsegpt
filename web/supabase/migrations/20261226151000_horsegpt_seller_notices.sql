-- Payment notices about a connected seller: remember which seller's Stripe account each came from, and know our own sellers.
-- Additive. Undo: supabase/undo/UNDO_20261226151000_horsegpt_seller_notices.sql

-- Kept so staff can run a failed notice again: Stripe only hands it over when asked as that seller.
alter table horsegpt.webhook_events add column if not exists account text;
comment on column horsegpt.webhook_events.account is 'The connected seller''s Stripe account the notice came from. Empty for our own account.';
create index if not exists idx_pay_accounts_stripe on horsegpt.pay_accounts (stripe_account_id) where stripe_account_id is not null;

-- Tells every admin once about one thing (the kind and key name it), in the app and wherever each of them gets safety alerts.
create or replace function horsegpt.tell_staff(p_kind text, p_key text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_alert uuid; a record;
begin
  insert into horsegpt.admin_alerts (kind, period_key, message) values (p_kind, p_key, left(p_title || '. ' || p_body, 1000))
  on conflict (kind, period_key) do nothing returning id into v_alert;
  if v_alert is null then return; end if;
  for a in select x.user_id from horsegpt.admins x loop
    perform horsegpt.notify(a.user_id, 'safety', 'staff_alert', p_title, p_body, p_link, null, 'admin_alert', v_alert);
  end loop;
end $$;

-- True when the account belongs to someone here. If not, staff get one alert for that account and the notice counts nothing.
create or replace function horsegpt.svc_seller_account_known(p_account text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.pay_accounts a where a.stripe_account_id = p_account) then return true; end if;
  perform horsegpt.tell_staff('webhook_failed', 'seller-' || p_account, 'A payment notice for a seller we don''t know',
    'Stripe account ' || p_account || ' isn''t on our books, so its notices are not counted.', '/admin/dlq');
  return false;
end $$;
revoke all on function horsegpt.tell_staff(text, text, text, text, text), horsegpt.svc_seller_account_known(text) from public, anon, authenticated;
grant execute on function horsegpt.svc_seller_account_known(text) to service_role;
