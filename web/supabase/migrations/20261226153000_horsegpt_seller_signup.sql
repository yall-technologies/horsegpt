-- Seller payment sign-up: a seller opens Stripe's own sign-up from the app, the server saves their Stripe account once,
-- and Stripe's answers say whether they can be paid by card. Starts switched off.
-- Additive. Undo: supabase/undo/UNDO_20261226153000_horsegpt_seller_signup.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('seller_signup', false, true, 'Sellers can sign up with Stripe to be paid by card. Stays off until the attorney has answered the question about marketplace payments and Stripe Connect is on in the Stripe account.')
on conflict (key) do nothing;
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('seller_opens_per_day', '20'::jsonb, false, false, 'How many times a day one seller can open Stripe''s sign-up.', 'integer', 1, 500, null, false, 'Seller sign-up opens a day', 'Payments', 'times'),
  ('seller_recheck_seconds', '30'::jsonb, false, false, 'A seller''s status is asked for again at Stripe when they open their page and the last answer is older than this.', 'integer', 5, 86400, null, false, 'Seconds a seller''s status is kept', 'Payments', 'seconds'),
  ('seller_ask_parent_hours', '24'::jsonb, false, false, 'How long a seller under 18 waits before asking their parent again.', 'integer', 1, 720, null, false, 'Hours between asking a parent', 'Payments', 'hours'),
  ('seller_country', to_jsonb('US'::text), false, false, 'The country new seller accounts are opened in at Stripe, as two capital letters. It can''t be changed on an account later.', 'text', null, null, 2, false, 'Country of new sellers', 'Payments', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('seller_opens_per_day', 'seller_recheck_seconds', 'seller_ask_parent_hours', 'seller_country')
on conflict (key) do nothing;

alter table horsegpt.pay_accounts
  add column if not exists stripe_state text not null default 'none' check (stripe_state in ('none', 'started', 'needs', 'checking', 'ready', 'blocked')),
  add column if not exists stripe_needs text[] not null default '{}',
  add column if not exists stripe_due_at timestamptz,
  add column if not exists stripe_asked_at timestamptz,
  add column if not exists parent_asked_at timestamptz,
  add column if not exists opened_by uuid,
  add column if not exists opened_at timestamptz,
  add column if not exists stripe_past jsonb not null default '[]' check (jsonb_typeof(stripe_past) = 'array'),
  add column if not exists opens_on date,
  add column if not exists opens integer not null default 0;
comment on column horsegpt.pay_accounts.stripe_state is 'What Stripe last said about this seller: ready means they can be paid by card.';
comment on column horsegpt.pay_accounts.stripe_needs is 'The names Stripe gives to what it still needs. Never the answers.';
comment on column horsegpt.pay_accounts.stripe_asked_at is 'When Stripe was asked. An older answer never replaces a newer one.';
comment on column horsegpt.pay_accounts.opened_by is 'Who opened the Stripe account, so whose details and bank it has: the seller, or a linked parent of a seller under 18.';
comment on column horsegpt.pay_accounts.stripe_past is 'Accounts set aside when somebody else had to open a new one, or when staff let the seller start over (over: true, never brought back), as {id, by, state, asked}. Their notices are still known. They never clear the seller.';
create index if not exists pay_accounts_stripe_past on horsegpt.pay_accounts using gin (stripe_past jsonb_path_ops);
create unique index if not exists pay_accounts_stripe_once on horsegpt.pay_accounts (stripe_account_id) where stripe_account_id is not null;

-- The account belongs to whoever opened it. This says if that person may still be paid for this seller: the seller, once
-- they are an adult, or a parent who is still linked to a seller under 18.
create or replace function horsegpt.seller_holder_ok(p_user uuid, p_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_by is not null and case when horsegpt.is_minor_account(p_user) then horsegpt.is_linked_parent(p_by, p_user) else p_by = p_user end;
$$;

-- The row a Stripe account belongs to, in use or set aside.
create or replace function horsegpt.seller_row_of(p_account text)
returns uuid language sql stable security definer set search_path = '' as $$
  select a.id from horsegpt.pay_accounts a
   where a.stripe_account_id = p_account or a.stripe_past @> jsonb_build_array(jsonb_build_object('id', p_account)) limit 1;
$$;

-- A saved Stripe account stays with its seller. It can be set aside for another one, never lost or passed on, by anyone.
create or replace function horsegpt.guard_seller_account()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (old.stripe_account_id is not null or old.stripe_past <> '[]') and (new.owner_id <> old.owner_id or exists (
       select 1 from (select old.stripe_account_id as id union all select x ->> 'id' from jsonb_array_elements(old.stripe_past) x) had
        where had.id is not null and had.id is distinct from new.stripe_account_id
          and not new.stripe_past @> jsonb_build_array(jsonb_build_object('id', had.id)))) then
    raise exception 'HG_ACCOUNT_KEPT: a saved Stripe account is not lost' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger pay_accounts_kept before update on horsegpt.pay_accounts for each row execute function horsegpt.guard_seller_account();

-- The one place that says if a member can be paid by card. Nobody can while seller_signup is off. Whoever opened the account must still be the right person.
create or replace function horsegpt.seller_cleared(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('seller_signup') and horsegpt.account_active(p_user) and exists (
    select 1 from horsegpt.pay_accounts a
     where a.owner_id = p_user and a.kind = 'seller' and a.stripe_account_id is not null and a.stripe_state = 'ready'
       and horsegpt.seller_holder_ok(p_user, a.opened_by) and (not horsegpt.is_minor_account(p_user) or horsegpt.flag_on('market_minors')));
$$;

-- For the basket: can this shop be paid by card right now?
create or replace function horsegpt.shop_takes_cards(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('market_card_pay') and exists (select 1 from horsegpt.shops s where s.id = p_shop and horsegpt.seller_cleared(s.owner_id));
$$;

-- For a bill from a barn or a practice. While sign-up is switched off, bills are paid the way they always were.
create or replace function horsegpt.bill_takes_cards(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not horsegpt.flag_on('seller_signup') or exists (select 1 from horsegpt.profiles p where p.id = p_page and horsegpt.seller_cleared(p.owner_id));
$$;

-- For what is sold in Learn and at events, and gifts, before a card checkout starts: a ticket, a paid course or video, a creator's
-- membership, or a gift to a fundraiser (its page's owner is paid). While sign-up is switched off, they are paid the way they always were.
create or replace function horsegpt.sale_takes_cards(p_kind text, p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not horsegpt.flag_on('seller_signup') or coalesce(horsegpt.seller_cleared(case
    when p_kind = 'ticket' then (select e.owner_id from horsegpt.event_ticket_types t join horsegpt.events e on e.id = t.event_id where t.id = p_id)
    when p_kind in ('course', 'video') then (select p.creator_id from horsegpt.learn_prices p where p.item_kind = p_kind and p.item_id = p_id)
    when p_kind = 'gift' then (select p.owner_id from horsegpt.fundraisers f join horsegpt.profiles p on p.id = f.profile_id where f.id = p_id)
    when p_kind = 'creator' then p_id end), false);
$$;

-- Whose sign-up this is: the member's own, or that of a child under 18 linked to them. Anyone else is refused.
create or replace function horsegpt.seller_of(p_child uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'HG_SIGN_IN: sign in first' using errcode = '42501'; end if;
  if p_child is null or p_child = (select auth.uid()) then return (select auth.uid()); end if;
  if horsegpt.guardian_teen_link(p_child) is null or not horsegpt.is_minor_account(p_child) then raise exception 'HG_NOT_PARENT: only a linked parent can do this' using errcode = '42501'; end if;
  return p_child;
end $$;

-- Everything the seller's page shows. Never the account's id. 'again': whoever opened the account can't be paid for this
-- seller any more, so a new one is needed. 'other': another linked parent has it, and what Stripe asks them is theirs alone.
create or replace function horsegpt.seller_signup_view(p_child uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_who uuid := horsegpt.seller_of(p_child); a horsegpt.pay_accounts%rowtype; v_minor boolean := horsegpt.is_minor_account(v_who); v_again boolean; v_other boolean; v_hide boolean;
begin
  select * into a from horsegpt.pay_accounts x where x.owner_id = v_who and x.kind = 'seller';
  v_again := a.stripe_account_id is not null and a.stripe_state <> 'blocked' and not horsegpt.seller_holder_ok(v_who, a.opened_by);
  v_other := a.stripe_account_id is not null and not v_again and a.stripe_state <> 'started' and v_who <> (select auth.uid()) and a.opened_by <> (select auth.uid());
  v_hide := v_again or v_other;
  return jsonb_build_object(
    'on', horsegpt.flag_on('seller_signup'), 'row', a.id, 'account', a.stripe_account_id is not null,
    'state', case when v_again then 'none' else coalesce(a.stripe_state, 'none') end, 'again', v_again, 'other', v_other,
    'needs', case when v_hide then '[]'::jsonb else to_jsonb(coalesce(a.stripe_needs, '{}')) end, 'due_at', case when not v_hide then a.stripe_due_at end,
    'cleared', horsegpt.seller_cleared(v_who),
    'stale', a.stripe_account_id is not null and not v_again and (a.stripe_asked_at is null or a.stripe_asked_at < clock_timestamp() - make_interval(secs => horsegpt.setting_int('seller_recheck_seconds', 30))),
    'under_18', v_minor, 'under_13', horsegpt.is_under_13_account(v_who), 'minors_on', horsegpt.flag_on('market_minors'),
    'has_parent', v_minor and horsegpt.is_linked_parent(null, v_who), 'asked_parent', a.parent_asked_at is not null);
end $$;

-- A seller aged 13 to 17 asks their parent, who does the sign-up. Stripe asks for a parent or guardian too.
create or replace function horsegpt.seller_signup_ask()
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt.seller_of(null); a horsegpt.pay_accounts%rowtype; v_hours integer := horsegpt.setting_int('seller_ask_parent_hours', 24);
begin
  if not horsegpt.flag_on('seller_signup') then raise exception 'HG_OFF: seller sign-up' using errcode = '22023'; end if;
  if not horsegpt.is_minor_account(v_me) then raise exception 'HG_NO_NEED: you can do this yourself' using errcode = '22023'; end if;
  if horsegpt.is_under_13_account(v_me) or not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent sells from their own account' using errcode = '42501'; end if;
  insert into horsegpt.pay_accounts (owner_id, kind) values (v_me, 'seller') on conflict (owner_id, kind) do nothing;
  select * into a from horsegpt.pay_accounts x where x.owner_id = v_me and x.kind = 'seller' for update;
  if a.parent_asked_at > now() - make_interval(hours => v_hours) then raise exception 'HG_TOO_SOON: % hours', v_hours using errcode = '22023'; end if;
  if horsegpt.market_tell_parents(v_me, 'Your child wants to be paid by card. You set it up with Stripe', '/pay/seller?child=' || v_me, a.id) = 0 then
    raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501';
  end if;
  update horsegpt.pay_accounts set parent_asked_at = now() where id = a.id;
end $$;

-- Says yes or no to opening Stripe's sign-up, and gives back the row it is for. p_again: Stripe sent the person back for
-- a fresh link, so nothing new may be agreed to here. A parent's yes is only ever kept from the button.
-- Only whoever opened an account goes on with it. When another person has to (a parent was unlinked, the seller turned 18, or
-- the first parent never got past the start), the old account is set aside and theirs is opened, or brought back if they had one.
create or replace function horsegpt.seller_signup_open(p_child uuid default null, p_again boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_who uuid := horsegpt.seller_of(p_child); v_me uuid := (select auth.uid()); v_minor boolean := horsegpt.is_minor_account(v_who);
  v_day date := (now() at time zone 'utc')::date; v_max integer := horsegpt.setting_int('seller_opens_per_day', 20); a horsegpt.pay_accounts%rowtype; v_new boolean; v_back jsonb;
begin
  if not horsegpt.flag_on('seller_signup') then raise exception 'HG_OFF: seller sign-up' using errcode = '22023'; end if;
  if v_minor and (horsegpt.is_under_13_account(v_who) or not horsegpt.flag_on('market_minors')) then raise exception 'HG_ADULTS_ONLY: a parent sells from their own account' using errcode = '42501'; end if;
  if v_minor and v_who = v_me then raise exception 'HG_PARENT_DOES: a parent does this step' using errcode = '42501'; end if;
  if not horsegpt.account_active(v_who) then raise exception 'HG_NOT_FOUND: account' using errcode = '22023'; end if;
  if not p_again then insert into horsegpt.pay_accounts (owner_id, kind) values (v_who, 'seller') on conflict (owner_id, kind) do nothing; end if;
  select * into a from horsegpt.pay_accounts x where x.owner_id = v_who and x.kind = 'seller' for update;
  v_new := a.opened_by is distinct from v_me;
  if p_again and a.stripe_account_id is null then raise exception 'HG_NOT_FOUND: sign-up' using errcode = '22023'; end if;
  if a.stripe_state = 'blocked' then raise exception 'HG_BLOCKED_BY_STRIPE: Stripe closed this account' using errcode = '22023'; end if;
  if v_new and a.stripe_account_id is not null and (p_again or (a.stripe_state <> 'started' and horsegpt.seller_holder_ok(v_who, a.opened_by))) then
    raise exception 'HG_OTHER_PERSON: somebody else opened this account' using errcode = '42501';
  end if;
  if a.opens_on = v_day and a.opens >= v_max then raise exception 'HG_RATE_LIMIT: % times a day', v_max using errcode = '54000'; end if;
  if v_new then
    select x into v_back from jsonb_array_elements(a.stripe_past) x where x ->> 'by' = v_me::text and not x ? 'over' limit 1;
    if v_back ->> 'state' = 'blocked' then raise exception 'HG_BLOCKED_BY_STRIPE: Stripe closed this account' using errcode = '22023'; end if;
    -- Stripe is asked again before an account that was brought back counts.
    update horsegpt.pay_accounts set opened_by = v_me, opened_at = clock_timestamp(), stripe_account_id = v_back ->> 'id', stripe_state = case when v_back is null then 'none' else 'started' end,
           stripe_needs = '{}', stripe_due_at = null, stripe_asked_at = null,
           stripe_past = coalesce((select jsonb_agg(x) from jsonb_array_elements(a.stripe_past) x where x ->> 'id' is distinct from v_back ->> 'id'), '[]')
             || case when a.stripe_account_id is null then '[]' else jsonb_build_array(jsonb_build_object('id', a.stripe_account_id, 'by', a.opened_by, 'state', a.stripe_state, 'asked', a.stripe_asked_at)) end
     where id = a.id;
    if a.stripe_account_id is not null then
      perform horsegpt.audit_write('pay.seller_account_set_aside', 'pay_account', a.id::text, jsonb_build_object('stripe', a.stripe_account_id, 'by', a.opened_by), jsonb_build_object('by', v_me), null);
    end if;
  end if;
  update horsegpt.pay_accounts x set opens_on = v_day, opens = case when x.opens_on = v_day then x.opens + 1 else 1 end where x.id = a.id;
  if v_minor and v_new then
    perform horsegpt.audit_write('pay.seller_parent_yes', 'pay_account', a.id::text, null, jsonb_build_object('child', v_who), null);
  end if;
  return a.id;
end $$;

-- Server only from here. The account saved for a row, or nothing. p_by: only if that person opened it.
create or replace function horsegpt.svc_seller_account(p_row uuid, p_by uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select a.stripe_account_id from horsegpt.pay_accounts a where a.id = p_row and a.kind = 'seller' and (p_by is null or a.opened_by = p_by);
$$;

-- Names this start of the sign-up: it changes when somebody new opens it, and when staff let the seller start over, so Stripe takes it as a new one too.
create or replace function horsegpt.svc_seller_opened(p_row uuid)
returns text language sql stable security definer set search_path = '' as $$
  select (extract(epoch from a.opened_at) * 1000000)::bigint::text from horsegpt.pay_accounts a where a.id = p_row and a.kind = 'seller';
$$;

-- Saves the Stripe account p_by opened, the first time, and answers with the one that is saved for them. If somebody else has
-- taken over since, theirs is only kept as set aside, and the answer is nothing.
create or replace function horsegpt.svc_seller_save(p_row uuid, p_account text, p_by uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare a horsegpt.pay_accounts%rowtype;
begin
  if p_account !~ '^acct_[A-Za-z0-9]{6,80}$' then raise exception 'HG_BAD_ACCOUNT: not a Stripe account' using errcode = '22023'; end if;
  select * into a from horsegpt.pay_accounts x where x.id = p_row and x.kind = 'seller' for update;
  if a.id is null or p_by is null then return null; end if;
  if horsegpt.seller_row_of(p_account) <> a.id then raise exception 'HG_ACCOUNT_TAKEN: another seller has this account' using errcode = '23505'; end if;
  if a.opened_by = p_by and a.stripe_account_id is not null then return a.stripe_account_id; end if;
  if horsegpt.seller_row_of(p_account) is not null then return null; end if;
  if a.opened_by = p_by then
    update horsegpt.pay_accounts set stripe_account_id = p_account, stripe_state = 'started' where id = a.id;
  elsif not exists (select 1 from jsonb_array_elements(a.stripe_past) x where x ->> 'by' = p_by::text and not x ? 'over') then
    update horsegpt.pay_accounts set stripe_past = stripe_past || jsonb_build_array(jsonb_build_object('id', p_account, 'by', p_by, 'state', 'started', 'asked', null)) where id = a.id;
  else return null; end if;
  perform horsegpt.audit_write('pay.seller_account_saved', 'pay_account', p_row::text, null, jsonb_build_object('stripe', p_account, 'by', p_by), null);
  return case when a.opened_by = p_by then p_account end;
end $$;

-- True when the account belongs to someone here, in use or set aside. The rest is unchanged.
create or replace function horsegpt.svc_seller_account_known(p_account text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.seller_row_of(p_account) is not null then return true; end if;
  perform horsegpt.tell_staff('webhook_failed', 'seller-' || p_account, 'A payment notice for a seller we don''t know',
    'Stripe account ' || p_account || ' isn''t on our books, so its notices are not counted.', '/admin/dlq');
  return false;
end $$;

-- Keeps what Stripe answered about an account. p_row and p_by, from the note we left on the account at Stripe, save an account
-- whose first save was lost. For an account that was set aside only its state is kept. An answer older than the one kept is dropped. The seller is told when it changes something for them,
-- so not when the account's owner can't be paid for them any more, nor that they can be paid while they can't.
create or replace function horsegpt.svc_seller_status(p_account text, p_row uuid, p_by uuid, p_state text, p_needs text[], p_due timestamptz, p_asked timestamptz, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare a horsegpt.pay_accounts%rowtype; v_title text; v_body text;
begin
  if p_row is not null and horsegpt.seller_row_of(p_account) is null then perform horsegpt.svc_seller_save(p_row, p_account, p_by); end if;
  select * into a from horsegpt.pay_accounts x where x.stripe_account_id = p_account and x.kind = 'seller' for update;
  if a.id is null then
    update horsegpt.pay_accounts x set stripe_past = (select jsonb_agg(case when e ->> 'id' = p_account and coalesce((e ->> 'asked')::timestamptz < p_asked, true)
             then e || jsonb_build_object('state', p_state, 'asked', p_asked) else e end) from jsonb_array_elements(x.stripe_past) e)
     where x.id = horsegpt.seller_row_of(p_account);
    return null;
  end if;
  if a.stripe_asked_at >= p_asked then return a.stripe_state; end if;
  update horsegpt.pay_accounts set stripe_state = p_state, stripe_due_at = p_due, stripe_asked_at = p_asked,
         stripe_needs = array(select left(n, 120) from unnest(coalesce(p_needs, '{}')) n limit 60) where id = a.id;
  if a.stripe_state <> p_state then
    perform horsegpt.audit_write('pay.seller_state', 'pay_account', a.id::text, jsonb_build_object('state', a.stripe_state), jsonb_build_object('state', p_state, 'stripe_reason', p_reason), null);
  end if;
  if not horsegpt.seller_holder_ok(a.owner_id, a.opened_by) or (p_state = 'ready' and not horsegpt.seller_cleared(a.owner_id)) then return p_state; end if;
  if a.stripe_state = p_state and not (p_state = 'ready' and p_due is not null and a.stripe_due_at is null) then return p_state; end if;
  if p_state = 'ready' and p_due is null then v_title := 'You can be paid by card now'; v_body := 'Stripe has cleared your account.';
  elsif p_state = 'ready' then v_title := 'Stripe needs something more from you'; v_body := 'You can still be paid by card. Finish it in time to keep it that way.';
  elsif p_state = 'blocked' then v_title := 'Stripe has closed your card payments'; v_body := 'Buyers can still pay you directly.';
  elsif p_state = 'needs' then v_title := 'Stripe needs something more from you'; v_body := 'You can''t be paid by card until it is done.';
  elsif a.stripe_state = 'ready' then v_title := 'Card payments are paused'; v_body := 'Stripe is checking your account.';
  else return p_state; end if;
  perform horsegpt.notify(a.owner_id, 'account', 'seller_payments', v_title, v_body, '/pay/seller', null, 'pay_account', a.id);
  if horsegpt.is_minor_account(a.owner_id) then
    perform horsegpt.market_tell_parents(a.owner_id, 'About your child''s card payments: ' || v_title, '/pay/seller?child=' || a.owner_id, a.id, v_body);
  end if;
  return p_state;
end $$;

-- Is this seller stuck because Stripe closed an account? Either the one in use, or, with none that works for them, one that was
-- set aside and whose opener would have to come back.
create or replace function horsegpt.seller_stuck(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.pay_accounts a where a.owner_id = p_user and a.kind = 'seller' and (
    (a.stripe_account_id is not null and a.stripe_state = 'blocked')
    or ((a.stripe_account_id is null or not horsegpt.seller_holder_ok(p_user, a.opened_by)) and exists (
      select 1 from jsonb_array_elements(a.stripe_past) x where x ->> 'state' = 'blocked' and not x ? 'over' and horsegpt.seller_holder_ok(p_user, (x ->> 'by')::uuid)))));
$$;

-- For staff: where a seller stands and who let them start over before. Never the account's id.
create or replace function horsegpt.admin_seller_view(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a horsegpt.pay_accounts%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can look up a seller' using errcode = '42501'; end if;
  select * into a from horsegpt.pay_accounts x where x.owner_id = p_user and x.kind = 'seller';
  return jsonb_build_object('row', a.id, 'on', horsegpt.flag_on('seller_signup'), 'state', coalesce(a.stripe_state, 'none'), 'cleared', horsegpt.seller_cleared(p_user), 'stuck', horsegpt.seller_stuck(p_user),
    'starts', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'by', nullif(btrim(concat_ws(' ', w.first_name, w.last_name)), ''), 'reason', l.reason) order by l.at desc)
      from horsegpt.audit_log l left join horsegpt.accounts w on w.user_id = l.actor where l.action = 'pay.seller_start_over' and l.target_id = a.id::text), '[]'::jsonb));
end $$;

-- Staff let a seller start over after Stripe closed their account. Only a closed account is set aside, for good, so no money that
-- was coming to the seller goes anywhere else. Staff never pick an account or a person: the new sign-up is opened the usual way,
-- by the seller, or by a linked parent of a seller under 18. The seller and their parents are told, and it is logged with the reason.
create or replace function horsegpt.admin_seller_start_over(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare a horsegpt.pay_accounts%rowtype; v_me uuid := (select auth.uid()); v_least integer := horsegpt.audit_reason_min(); v_past jsonb;
  v_title text := 'You can set up card payments again'; v_body text := 'HorseGPT staff cleared the way after Stripe closed the old account. You sign up with Stripe again from the start.';
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can let a seller start over' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < v_least then raise exception 'HG_REASON_REQUIRED: % letters or more', v_least using errcode = '22023'; end if;
  if p_user = v_me or horsegpt.is_linked_parent(v_me, p_user) then raise exception 'HG_NOT_ALLOWED: not for yourself or your own child' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.admins ad where ad.user_id = p_user) and not horsegpt.is_owner() then raise exception 'HG_NOT_ALLOWED: only the Owner can do this for another admin' using errcode = '42501'; end if;
  if not horsegpt.flag_on('seller_signup') then raise exception 'HG_OFF: seller sign-up' using errcode = '22023'; end if;
  select * into a from horsegpt.pay_accounts x where x.owner_id = p_user and x.kind = 'seller' for update;
  if not horsegpt.seller_stuck(p_user) then raise exception 'HG_NOT_CLOSED: Stripe has not closed this seller''s account' using errcode = '22023'; end if;
  v_past := coalesce((select jsonb_agg(case when x ->> 'state' = 'blocked' then x || '{"over": true}' else x end) from jsonb_array_elements(a.stripe_past) x), '[]');
  if a.stripe_account_id is not null and a.stripe_state = 'blocked' then
    update horsegpt.pay_accounts set stripe_account_id = null, stripe_state = 'none', stripe_needs = '{}', stripe_due_at = null, stripe_asked_at = null, parent_asked_at = null, opened_by = null, opened_at = null,
           stripe_past = v_past || jsonb_build_array(jsonb_build_object('id', a.stripe_account_id, 'by', a.opened_by, 'state', a.stripe_state, 'asked', a.stripe_asked_at, 'over', true)) where id = a.id;
  else update horsegpt.pay_accounts set stripe_past = v_past where id = a.id; end if;
  perform horsegpt.audit_write('pay.seller_start_over', 'pay_account', a.id::text, jsonb_build_object('stripe', a.stripe_account_id, 'by', a.opened_by, 'state', a.stripe_state, 'past', a.stripe_past), jsonb_build_object('seller', p_user), p_reason);
  perform horsegpt.notify(p_user, 'account', 'seller_payments', v_title, v_body, '/pay/seller', null, 'pay_account', a.id);
  if horsegpt.is_minor_account(p_user) then
    perform horsegpt.market_tell_parents(p_user, 'About your child''s card payments: ' || v_title, '/pay/seller?child=' || p_user, a.id, v_body);
  end if;
end $$;

-- A card order needs a seller Stripe has cleared. The rest of both functions is unchanged.
create or replace function horsegpt.shop_order_place(p_shop uuid, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.shops%rowtype; b record; v_id uuid; v_ship boolean := coalesce((p ->> 'ship')::boolean, false); v_max integer := horsegpt.setting_int('shop_orders_per_day', 30); v_minor boolean := horsegpt.is_minor_account(v_me); v_card boolean := coalesce((p ->> 'card')::boolean, false); v_no integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if v_card and not horsegpt.flag_on('market_card_pay') then raise exception 'HG_OFF: card payments' using errcode = '22023'; end if;
  if v_minor and not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent can do this from their own account' using errcode = '42501'; end if;
  if horsegpt.shop_is_mine(p_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  select * into b from horsegpt.shop_basket(p_shop, p_lines, p ->> 'code', v_ship);
  select * into s from horsegpt.shops where id = p_shop for update;
  if not s.open then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if not v_ship and not s.pickup then raise exception 'HG_NO_PICKUP: this shop only ships' using errcode = '22023'; end if;
  if v_ship and char_length(btrim(coalesce(p ->> 'ship_to', ''))) < 10 then raise exception 'HG_NO_ADDRESS: write the address to send it to' using errcode = '22023'; end if;
  if horsegpt.market_num(p ->> 'seen_cents') <> b.total_cents then raise exception 'HG_PRICE_MOVED: the price changed since you opened this' using errcode = '22023'; end if;
  if btrim(coalesce(p ->> 'note', '')) <> '' and horsegpt.market_quiet_me(v_me, s.owner_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if b.total_cents < 1 then v_card := false; end if;
  if v_card and not horsegpt.seller_cleared(s.owner_id) then raise exception 'HG_NO_CARDS: this shop is not set up for cards' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.shop_orders o where o.buyer_id = v_me and o.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % orders a day', v_max using errcode = '54000'; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_id, kind, status, pay_how, pickup, ship_to, note, items_cents, off_cents, ship_cents, total_cents, code_id)
  values (p_shop, v_no, v_me, 'online', case when v_minor then 'waiting_parent' else 'new' end, case when v_card then 'card' else 'direct' end, not v_ship, case when v_ship then left(btrim(p ->> 'ship_to'), 500) end, nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), b.items_cents, b.off_cents, b.ship_cents, b.total_cents, b.code_id) returning id into v_id;
  perform horsegpt.shop_add_lines(v_id, p_lines);
  if v_minor then
    if horsegpt.market_tell_parents(v_me, 'Your child wants to order from ' || s.name || '. Say yes or no', '/market/parent', v_id) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  else perform horsegpt.shop_order_start(v_id); end if;
  return v_id;
end $$;

create or replace function horsegpt.shop_order_parent(p_order uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  if o.id is null or horsegpt.guardian_teen_link(o.buyer_id) is null then raise exception 'HG_NOT_PARENT: only a linked parent can answer this' using errcode = '42501'; end if;
  if o.status <> 'waiting_parent' then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  if p_yes and not exists (select 1 from horsegpt.shops s where s.id = o.shop_id and s.open and horsegpt.flag_on('market_shops') and horsegpt.account_active(s.owner_id)
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = o.buyer_id and b.blocked = s.owner_id) or (b.blocker = s.owner_id and b.blocked = o.buyer_id))) then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if p_yes and o.pay_how = 'card' and not exists (select 1 from horsegpt.shops s where s.id = o.shop_id and horsegpt.seller_cleared(s.owner_id)) then raise exception 'HG_NO_CARDS: this shop is not set up for cards' using errcode = '22023'; end if;
  if p_yes then perform horsegpt.shop_order_start(p_order); else update horsegpt.shop_orders set status = 'cancelled' where id = p_order; end if;
  perform horsegpt.audit_write('market.parent_answer', 'shop_order', p_order::text, null, jsonb_build_object('yes', p_yes), null);
  perform horsegpt.notify(o.buyer_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your order is in' else 'Your parent said no to your order' end, null, '/shop/orders', (select auth.uid()), 'shop_order', p_order);
end $$;

revoke all on function horsegpt.guard_seller_account(), horsegpt.seller_holder_ok(uuid, uuid), horsegpt.seller_row_of(text), horsegpt.seller_cleared(uuid), horsegpt.seller_of(uuid), horsegpt.shop_takes_cards(uuid), horsegpt.bill_takes_cards(uuid), horsegpt.sale_takes_cards(text, uuid), horsegpt.seller_signup_view(uuid),
  horsegpt.seller_signup_ask(), horsegpt.seller_signup_open(uuid, boolean), horsegpt.seller_stuck(uuid), horsegpt.admin_seller_view(uuid), horsegpt.admin_seller_start_over(uuid, text), horsegpt.svc_seller_opened(uuid), horsegpt.svc_seller_account(uuid, uuid), horsegpt.svc_seller_save(uuid, text, uuid),
  horsegpt.svc_seller_status(text, uuid, uuid, text, text[], timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function horsegpt.shop_takes_cards(uuid), horsegpt.bill_takes_cards(uuid), horsegpt.sale_takes_cards(text, uuid), horsegpt.seller_signup_view(uuid), horsegpt.seller_signup_ask(), horsegpt.seller_signup_open(uuid, boolean),
  horsegpt.admin_seller_view(uuid), horsegpt.admin_seller_start_over(uuid, text) to authenticated;
grant execute on function horsegpt.svc_seller_opened(uuid), horsegpt.svc_seller_account(uuid, uuid), horsegpt.svc_seller_save(uuid, text, uuid), horsegpt.svc_seller_status(text, uuid, uuid, text, text[], timestamptz, timestamptz, text) to service_role;
