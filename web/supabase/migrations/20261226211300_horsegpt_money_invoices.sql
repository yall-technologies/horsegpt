-- Invoices the way a barn really bills: clients without an account, own lines, estimates, part payments, late fees, reminders and a private link.
-- Additive. Undo: supabase/undo/UNDO_20261226211300_horsegpt_money_invoices.sql

create table if not exists horsegpt.money_clients (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 40),
  address text check (char_length(address) <= 300),
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists money_clients_barn_idx on horsegpt.money_clients (barn_id, name);
create index if not exists money_clients_by_idx on horsegpt.money_clients (created_by);
comment on table horsegpt.money_clients is 'People a barn bills who have no account here. Only the barn''s money people read them.';

alter table horsegpt.client_invoices alter column client_user_id drop not null;
alter table horsegpt.client_invoices add column if not exists client_id uuid references horsegpt.money_clients (id) deferrable initially deferred;
alter table horsegpt.client_invoices add column if not exists kind text not null default 'invoice' check (kind in ('invoice', 'estimate'));
alter table horsegpt.client_invoices add column if not exists answer text check (answer in ('yes', 'no'));
alter table horsegpt.client_invoices add column if not exists answered_at timestamptz;
alter table horsegpt.client_invoices add column if not exists reminded_at timestamptz;
alter table horsegpt.client_invoices add constraint client_invoices_one_client check (num_nonnulls(client_user_id, client_id) = 1);
create index if not exists client_invoices_outside_idx on horsegpt.client_invoices (client_id) where client_id is not null;

create table if not exists horsegpt.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references horsegpt.client_invoices (id) on delete cascade,
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  paid_on date not null default current_date,
  paid_how text not null default 'other' check (paid_how in ('cash', 'check', 'card', 'transfer', 'wallet', 'other')),
  note text check (char_length(note) <= 300),
  card_ref text unique check (char_length(card_ref) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists invoice_payments_invoice_idx on horsegpt.invoice_payments (invoice_id, paid_on);
create index if not exists invoice_payments_by_idx on horsegpt.invoice_payments (created_by) where created_by is not null;
comment on table horsegpt.invoice_payments is 'Money that came in on an invoice, whole or in part.';

create table if not exists horsegpt.invoice_links (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references horsegpt.client_invoices (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique,
  ends_at timestamptz not null,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invoice_links_invoice_idx on horsegpt.invoice_links (invoice_id);
create index if not exists invoice_links_by_idx on horsegpt.invoice_links (created_by);
comment on table horsegpt.invoice_links is 'A private link to one invoice for a client without an account. Only a fingerprint of the code is kept.';

alter table horsegpt.money_clients enable row level security;
alter table horsegpt.money_clients force row level security;
alter table horsegpt.invoice_payments enable row level security;
alter table horsegpt.invoice_payments force row level security;
alter table horsegpt.invoice_links enable row level security;
alter table horsegpt.invoice_links force row level security;
create policy money_clients_read on horsegpt.money_clients for select to authenticated using (horsegpt.barn_can(barn_id, 'money'));
create policy money_clients_add on horsegpt.money_clients for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'money'));
create policy money_clients_change on horsegpt.money_clients for update to authenticated using (horsegpt.barn_can(barn_id, 'money')) with check (horsegpt.barn_can(barn_id, 'money'));
create policy invoice_payments_read on horsegpt.invoice_payments for select to authenticated using (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id));
create policy invoice_links_read on horsegpt.invoice_links for select to authenticated using (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id and horsegpt.barn_can(i.barn_id, 'money')));
revoke all on horsegpt.money_clients, horsegpt.invoice_payments, horsegpt.invoice_links from public, anon, authenticated;
grant select on horsegpt.money_clients to authenticated;
-- The client reads their payments but not the barn's note on them: that comes only from invoice_pay_notes below.
grant select (id, invoice_id, amount_cents, paid_on, paid_how, created_by, created_at) on horsegpt.invoice_payments to authenticated;
grant select (id, invoice_id, created_by, ends_at, opened_at, created_at) on horsegpt.invoice_links to authenticated;
grant insert (created_by, barn_id, name, email, phone, address, notes), update (name, email, phone, address, notes, archived_at) on horsegpt.money_clients to authenticated;
grant select, insert, update, delete on horsegpt.money_clients, horsegpt.invoice_payments, horsegpt.invoice_links to service_role;
create trigger money_clients_touch before update on horsegpt.money_clients for each row execute function horsegpt.touch_updated_at();

-- A client with an account must be on the barn's team; one without must be on the barn's own list.
create or replace function horsegpt.check_client_on_team()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_client uuid := (to_jsonb(new) ->> 'client_id')::uuid;
begin
  if new.client_user_id is not null and not horsegpt._barn_access(new.client_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the client to the barn first' using errcode = '22023';
  end if;
  if v_client is not null and not exists (select 1 from horsegpt.money_clients c where c.id = v_client and c.barn_id = new.barn_id) then
    raise exception 'HG_NOT_YOUR_CLIENT: pick a client from this barn''s list' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger client_invoices_outside_check before insert or update of client_id, barn_id on horsegpt.client_invoices for each row execute function horsegpt.check_client_on_team();

-- The nightly job marks late invoices. An estimate is never late, and a client without an account has nobody here to tell.
create or replace function horsegpt.money_estimate_never_late()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.kind = 'estimate' and new.status = 'overdue' then return null; end if;
  if new.kind = 'estimate' and new.status = 'paid' then raise exception 'HG_ESTIMATE: make an invoice from the estimate first' using errcode = '22023'; end if;
  return new;
end $$;
create trigger client_invoices_estimate before update of status on horsegpt.client_invoices for each row execute function horsegpt.money_estimate_never_late();
create or replace function horsegpt.money_notice_needs_person()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is null and new.kind = 'invoice_overdue' then return null; end if;
  return new;
end $$;
create trigger care_notifications_person before insert on horsegpt.care_notifications for each row execute function horsegpt.money_notice_needs_person();

create or replace function horsegpt.invoice_balance(p_invoice uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(l.amount_cents) from horsegpt.invoice_lines l where l.invoice_id = p_invoice), 0)::bigint
       - coalesce((select sum(p.amount_cents) from horsegpt.invoice_payments p where p.invoice_id = p_invoice), 0)::bigint;
$$;

-- ---------- A closed month holds for invoices too ----------
-- The report shows a payment on its own day, shared out over the invoice's lines. So on a closed day no payment comes, goes or changes, however it is written.
-- Let through: a card payment (our server, on the day the money moved) and an invoice that is going away with its barn.
create or replace function horsegpt.money_payment_lock_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    if new.invoice_id = old.invoice_id and new.amount_cents = old.amount_cents and new.paid_on = old.paid_on then return new; end if;
  end if;
  if exists (select 1 from horsegpt.client_invoices i where (tg_op <> 'INSERT' and i.id = old.invoice_id and horsegpt.money_locked(null, i.barn_id, old.paid_on))
                                                          or (tg_op <> 'DELETE' and i.id = new.invoice_id and horsegpt.money_locked(null, i.barn_id, new.paid_on))) then
    raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023';
  end if;
  return coalesce(new, old);
end $$;
create trigger invoice_payments_lock before insert or update or delete on horsegpt.invoice_payments for each row execute function horsegpt.money_payment_lock_guard();

create or replace function horsegpt.money_paid_in_closed(p_invoice uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.invoice_payments p join horsegpt.client_invoices i on i.id = p.invoice_id where p.invoice_id = p_invoice and horsegpt.money_locked(null, i.barn_id, p.paid_on));
$$;

-- Lines decide which category and horse a payment counts for, so they hold still once part of the invoice was paid in a closed month. Words can still be fixed.
create or replace function horsegpt.money_invoice_line_lock_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    if new.invoice_id = old.invoice_id and new.qty = old.qty and new.unit_cents = old.unit_cents and new.source_kind = old.source_kind and new.created_at = old.created_at
       and (new.animal_id is not distinct from old.animal_id or current_setting('horsegpt.merging', true) = 'on') then return new; end if;
  end if;
  if (tg_op <> 'INSERT' and horsegpt.money_paid_in_closed(old.invoice_id)) or (tg_op <> 'DELETE' and horsegpt.money_paid_in_closed(new.invoice_id)) then
    raise exception 'HG_BOOKS_CLOSED: part of this invoice was paid in a closed month, so its lines and fees can''t change. Open the month again under Close a month first' using errcode = '22023';
  end if;
  return coalesce(new, old);
end $$;
create trigger invoice_lines_lock before insert or update or delete on horsegpt.invoice_lines for each row execute function horsegpt.money_invoice_line_lock_guard();

-- Nor can the whole invoice move to other books or be deleted with those payments on it.
create or replace function horsegpt.money_invoice_lock_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    if new.barn_id = old.barn_id then return new; end if;
    if exists (select 1 from horsegpt.invoice_payments p where p.invoice_id = old.id and horsegpt.money_locked(null, new.barn_id, p.paid_on)) then
      raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023';
    end if;
  end if;
  if horsegpt.money_paid_in_closed(old.id) then
    raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023';
  end if;
  return coalesce(new, old);
end $$;
create trigger client_invoices_lock before update of barn_id or delete on horsegpt.client_invoices for each row execute function horsegpt.money_invoice_lock_guard();

-- However an invoice gets to "paid" (by hand, by card, by a part payment), what was still owed is written down as a payment once.
create or replace function horsegpt.invoice_paid_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_left bigint := horsegpt.invoice_balance(new.id);
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and v_left > 0 then
    insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how, created_by)
    values (new.id, v_left, coalesce(new.paid_on, current_date), case when (select auth.uid()) is null then 'card' else 'other' end, (select auth.uid()));
  end if;
  return null;
end $$;
create trigger client_invoices_paid_row after update of status on horsegpt.client_invoices for each row execute function horsegpt.invoice_paid_row();
insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how, created_by)
select i.id, horsegpt.invoice_balance(i.id), coalesce(i.paid_on, i.updated_at::date), 'other', i.created_by from horsegpt.client_invoices i
 where i.status = 'paid' and horsegpt.invoice_balance(i.id) > 0;

create or replace function horsegpt.invoice_mine(p_invoice uuid)
returns horsegpt.client_invoices language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype;
begin
  select * into i from horsegpt.client_invoices where id = p_invoice for update;
  if not found or not horsegpt.barn_can(i.barn_id, 'money') then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501'; end if;
  return i;
end $$;

create or replace function horsegpt.invoice_pay_add(p_invoice uuid, p_amount_cents bigint, p_paid_on date default current_date, p_paid_how text default 'other', p_note text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype := horsegpt.invoice_mine(p_invoice); v_left bigint;
begin
  if i.kind <> 'invoice' or i.status not in ('sent', 'overdue') then raise exception 'HG_NOT_OPEN: only an invoice that was sent and not paid takes a payment' using errcode = '22023'; end if;
  v_left := horsegpt.invoice_balance(i.id);
  if p_amount_cents is null or p_amount_cents < 1 or p_amount_cents > v_left then raise exception 'HG_TOO_MUCH: the most this invoice can take is what is still owed' using errcode = '22023'; end if;
  insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how, note, created_by)
  values (i.id, p_amount_cents, coalesce(p_paid_on, current_date), coalesce(p_paid_how, 'other'), nullif(btrim(p_note), ''), (select auth.uid()));
  if p_amount_cents = v_left then perform horsegpt.invoice_mark_paid(i.id, coalesce(p_paid_on, current_date)); end if;
  return v_left - p_amount_cents;
end $$;

-- The notes on an invoice's payments, for the barn's money people only.
create or replace function horsegpt.invoice_pay_notes(p_invoice uuid)
returns table (id uuid, note text) language sql stable security definer set search_path = '' as $$
  select p.id, p.note from horsegpt.invoice_payments p join horsegpt.client_invoices i on i.id = p.invoice_id
   where p.invoice_id = p_invoice and p.note is not null and horsegpt.barn_can(i.barn_id, 'money');
$$;

-- A card payment that went through, told by Stripe to our own server. Written down once per checkout, and only while money_card_pay is on.
-- When it isn't what the invoice needed by then (a part was paid while the card page was open, or the invoice was paid or cancelled), the barn is told.
create or replace function horsegpt.invoice_card_paid(p_invoice uuid, p_cents bigint, p_paid_on date, p_ref text)
returns text language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype; v_owed bigint; v_over bigint; v_paid text := '$' || to_char(p_cents / 100.0, 'FM999,999,990.00'); v_name text;
begin
  select * into i from horsegpt.client_invoices where id = p_invoice for update;
  if not found or i.kind <> 'invoice' then raise exception 'HG_NOT_FOUND: that invoice is gone' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.invoice_payments p where p.card_ref = p_ref) then return 'duplicate'; end if;
  if not horsegpt.flag_on('money_card_pay') then return 'off'; end if;
  v_owed := case when i.status in ('sent', 'overdue') then greatest(horsegpt.invoice_balance(i.id), 0) else 0 end;
  insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how, card_ref) values (i.id, p_cents, p_paid_on, 'card', p_ref);
  if i.status in ('sent', 'overdue') and p_cents >= v_owed then
    update horsegpt.client_invoices set status = 'paid', paid_on = p_paid_on where id = i.id;
    update horsegpt.calendar_events set status = 'done', done_at = now() where source_table = 'client_invoices' and source_id = i.id and status = 'open';
  end if;
  if p_cents = v_owed then return 'paid'; end if;
  v_over := p_cents - v_owed;
  v_name := 'invoice ' || coalesce(i.number, '');
  perform horsegpt.notify(horsegpt.money_keeper(i.created_by, i.barn_id), 'comments', 'invoice_card_differs', 'A card payment of ' || v_paid || ' came in on ' || v_name,
    case when v_over > 0 then '$' || to_char(v_over / 100.0, 'FM999,999,990.00') || ' more than was still owed. Give it back or take it off their next invoice.'
         else '$' || to_char(-v_over / 100.0, 'FM999,999,990.00') || ' is still owed.' end, '/money/invoices/' || i.id, null, 'client_invoice', i.id);
  if v_over > 0 then
    perform horsegpt.notify(i.client_user_id, 'comments', 'invoice_card_differs', 'Your card paid ' || v_paid || ' on ' || v_name,
      '$' || to_char(v_over / 100.0, 'FM999,999,990.00') || ' more than was still owed. The barn was told.', '/money/bills', null, 'client_invoice', i.id);
    return 'over';
  end if;
  return 'part';
end $$;

-- Takes back a payment written down by mistake. A card payment stays: that money really moved.
create or replace function horsegpt.invoice_pay_drop(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.invoice_payments%rowtype; i horsegpt.client_invoices%rowtype;
begin
  select * into p from horsegpt.invoice_payments where id = p_payment;
  if not found then raise exception 'HG_NOT_FOUND: that payment is gone' using errcode = '22023'; end if;
  i := horsegpt.invoice_mine(p.invoice_id);
  if p.paid_how = 'card' and p.created_by is null then raise exception 'HG_CARD_PAID: a card payment can only be refunded, not removed' using errcode = '22023'; end if;
  delete from horsegpt.invoice_payments where id = p.id;
  if i.status = 'paid' then
    update horsegpt.client_invoices set status = 'sent', paid_on = null where id = i.id;
    update horsegpt.calendar_events set status = 'open', done_at = null, done_by = null where source_table = 'client_invoices' and source_id = i.id and status = 'done';
  end if;
end $$;

-- Sends a draft: an invoice also lands on the calendar of a client with an account, an estimate asks for a yes or no.
create or replace function horsegpt.invoice_send(p_invoice uuid, p_due_on date default null::date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype; v_ev uuid; v_due date;
begin
  select * into i from horsegpt.client_invoices where id = p_invoice for update;
  if not found or not horsegpt.barn_can(i.barn_id, 'money') then
    raise exception 'HG_NOT_ALLOWED: sending invoices needs money access' using errcode = '42501';
  end if;
  if i.status <> 'draft' then raise exception 'HG_NOT_DRAFT: this invoice was already sent' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.invoice_lines l where l.invoice_id = i.id) then raise exception 'HG_EMPTY: add a line first' using errcode = '22023'; end if;
  v_due := coalesce(p_due_on, i.due_on, current_date + horsegpt.setting_int('money_client_terms_days', 15));
  update horsegpt.client_invoices set status = 'sent', issued_on = current_date, due_on = v_due,
         number = coalesce(number, to_char(current_date, 'YYYYMM') || '-' || upper(left(replace(id::text, '-', ''), 6)))
   where id = i.id;
  if i.kind = 'invoice' then
    insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, assignees, source_table, source_id)
    values ((select auth.uid()), i.barn_id, 'money', 'invoice_due', 'Invoice due', v_due::timestamp at time zone 'UTC', true,
            array_remove(array[i.client_user_id], null), 'client_invoices', i.id)
    returning id into v_ev;
  end if;
  return v_ev;
end $$;

-- A draft with its lines in one go: for a client with an account or one from the barn's own list. Saving again replaces the lines.
create or replace function horsegpt.invoice_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_barn uuid := (p ->> 'barn_id')::uuid; v_id uuid := p_id; i horsegpt.client_invoices%rowtype; v_visits uuid[] := '{}';
begin
  if jsonb_array_length(coalesce(p -> 'lines', '[]'::jsonb)) = 0 then raise exception 'HG_EMPTY: add a line first' using errcode = '22023'; end if;
  if v_id is null then
    if v_barn is null or not horsegpt.barn_can(v_barn, 'money') then raise exception 'HG_NOT_ALLOWED: invoices need money access' using errcode = '42501'; end if;
    insert into horsegpt.client_invoices (barn_id, client_user_id, client_id, kind, due_on, notes, created_by)
    values (v_barn, nullif(p ->> 'client_user_id', '')::uuid, nullif(p ->> 'client_id', '')::uuid, coalesce(p ->> 'kind', 'invoice'), nullif(p ->> 'due_on', '')::date, nullif(btrim(p ->> 'notes'), ''), v_me)
    returning id into v_id;
  else
    i := horsegpt.invoice_mine(v_id);
    v_barn := i.barn_id;
    if i.status <> 'draft' then raise exception 'HG_NOT_DRAFT: only a draft can be changed. Cancel it and make a new one' using errcode = '22023'; end if;
    update horsegpt.client_invoices set client_user_id = nullif(p ->> 'client_user_id', '')::uuid, client_id = nullif(p ->> 'client_id', '')::uuid, due_on = nullif(p ->> 'due_on', '')::date, notes = nullif(btrim(p ->> 'notes'), '') where id = v_id;
    v_visits := array(select l.care_record_id from horsegpt.invoice_lines l where l.invoice_id = v_id and l.care_record_id is not null);
    delete from horsegpt.invoice_lines where invoice_id = v_id;
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'lines') x where nullif(x.value ->> 'expense_id', '') is not null
              and not exists (select 1 from horsegpt.expenses e where e.id = (x.value ->> 'expense_id')::uuid and e.barn_id = v_barn))
     or exists (select 1 from jsonb_array_elements(p -> 'lines') x where nullif(x.value ->> 'animal_id', '') is not null and not horsegpt.money_horse_ok((x.value ->> 'animal_id')::uuid, v_barn)) then
    raise exception 'HG_NOT_FOUND: a line points at something that is not this barn''s' using errcode = '42501';
  end if;
  insert into horsegpt.invoice_lines (invoice_id, animal_id, description, qty, unit_cents, source_kind, expense_id, care_record_id, created_at)
  select v_id, nullif(x.value ->> 'animal_id', '')::uuid, btrim(x.value ->> 'description'), coalesce((x.value ->> 'qty')::numeric, 1), (x.value ->> 'unit_cents')::bigint,
         coalesce(x.value ->> 'source_kind', 'other'), nullif(x.value ->> 'expense_id', '')::uuid,
         case when nullif(x.value ->> 'care_record_id', '')::uuid = any (v_visits) then (x.value ->> 'care_record_id')::uuid end, now() + x.ordinality * interval '1 microsecond'
    from jsonb_array_elements(p -> 'lines') with ordinality x order by x.ordinality;
  return v_id;
end $$;

-- A new draft with the same client and lines. An estimate becomes an invoice this way and is marked as used.
create or replace function horsegpt.invoice_copy(p_invoice uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype := horsegpt.invoice_mine(p_invoice); v_id uuid;
begin
  insert into horsegpt.client_invoices (barn_id, client_user_id, client_id, notes, created_by) values (i.barn_id, i.client_user_id, i.client_id, i.notes, (select auth.uid())) returning id into v_id;
  insert into horsegpt.invoice_lines (invoice_id, animal_id, description, qty, unit_cents, source_kind, created_at)
  select v_id, l.animal_id, l.description, l.qty, l.unit_cents, l.source_kind, now() + row_number() over (order by l.created_at, l.id) * interval '1 microsecond' from horsegpt.invoice_lines l where l.invoice_id = i.id order by l.created_at, l.id;
  if i.kind = 'estimate' and i.status = 'sent' then update horsegpt.client_invoices set answer = coalesce(answer, 'yes'), answered_at = coalesce(answered_at, now()) where id = i.id; end if;
  return v_id;
end $$;

create or replace function horsegpt.estimate_answer(p_invoice uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); i horsegpt.client_invoices%rowtype;
begin
  update horsegpt.client_invoices set answer = case when p_yes then 'yes' else 'no' end, answered_at = now()
   where id = p_invoice and client_user_id = v_me and kind = 'estimate' and status = 'sent' and answer is null and horsegpt.is_member() returning * into i;
  if not found then raise exception 'HG_NOT_OPEN: that estimate is no longer waiting for an answer' using errcode = '22023'; end if;
  perform horsegpt.notify(horsegpt.money_keeper(i.created_by, i.barn_id), 'comments', 'estimate_answer', horsegpt.display_name(v_me) || case when p_yes then ' said yes to estimate ' else ' said no to estimate ' end || coalesce(i.number, ''), null, '/money/invoices/' || i.id, v_me, 'client_invoice', i.id);
end $$;

-- One reminder a day per invoice, to a client with an account.
create or replace function horsegpt.invoice_remind(p_invoice uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype := horsegpt.invoice_mine(p_invoice);
begin
  if i.status not in ('sent', 'overdue') then raise exception 'HG_NOT_OPEN: only an invoice that was sent and not paid can be reminded about' using errcode = '22023'; end if;
  if i.client_user_id is null then raise exception 'HG_NO_ACCOUNT: this client has no account here. Print the invoice or send them the link' using errcode = '22023'; end if;
  if i.reminded_at > now() - interval '1 day' then raise exception 'HG_RATE_LIMIT: you reminded them in the last day already' using errcode = '54000'; end if;
  update horsegpt.client_invoices set reminded_at = now() where id = i.id;
  perform horsegpt.notify(i.client_user_id, 'comments', 'invoice_reminder', 'Reminder: invoice ' || coalesce(i.number, '') || ' is ' || case when i.due_on < current_date then 'past due' else 'due ' || to_char(i.due_on, 'Mon FMDD') end,
    (select p.name from horsegpt.profiles p where p.id = i.barn_id), '/money/bills', (select auth.uid()), 'client_invoice', i.id);
end $$;

create or replace function horsegpt.invoice_late_fee(p_invoice uuid, p_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype := horsegpt.invoice_mine(p_invoice);
begin
  if i.kind <> 'invoice' or i.status not in ('sent', 'overdue') or i.due_on >= current_date then raise exception 'HG_NOT_LATE: a late fee can only go on an invoice that is past due' using errcode = '22023'; end if;
  if p_cents is null or p_cents < 1 then raise exception 'HG_BAD_AMOUNT: enter an amount more than 0' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.invoice_lines l where l.invoice_id = i.id and l.description = 'Late fee ' || to_char(current_date, 'Mon YYYY')) then raise exception 'HG_ALREADY: this month''s late fee is already on it' using errcode = '22023'; end if;
  insert into horsegpt.invoice_lines (invoice_id, description, unit_cents, source_kind) values (i.id, 'Late fee ' || to_char(current_date, 'Mon YYYY'), p_cents, 'other');
end $$;

create or replace function horsegpt.invoice_link_make(p_invoice uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype := horsegpt.invoice_mine(p_invoice); v_code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not horsegpt.flag_on('money_invoice_links') then raise exception 'HG_OFF: private invoice links are switched off' using errcode = '22023'; end if;
  if i.status = 'draft' then raise exception 'HG_NOT_SENT: send it first' using errcode = '22023'; end if;
  delete from horsegpt.invoice_links where invoice_id = i.id;
  insert into horsegpt.invoice_links (invoice_id, created_by, code_hash, ends_at)
  values (i.id, (select auth.uid()), encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), now() + make_interval(days => horsegpt.setting_int('money_invoice_link_days')));
  return v_code;
end $$;

-- What a person holding the link sees: this one invoice, nothing else about the barn or its horses. Asked for only by our own server.
create or replace function horsegpt.invoice_by_link(p_code text, p_visitor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k horsegpt.invoice_links%rowtype; i horsegpt.client_invoices%rowtype;
begin
  if not horsegpt.flag_on('money_invoice_links') then return null; end if;
  if not horsegpt_lockbox.rate_ok('invoice_by_link:visitor', coalesce(p_visitor, ''), 30, interval '10 minutes') then raise exception 'HG_RATE_LIMIT: too many tries. Wait ten minutes' using errcode = '54000'; end if;
  select * into k from horsegpt.invoice_links where code_hash = encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex') and ends_at > now();
  if not found then return null; end if;
  select * into i from horsegpt.client_invoices where id = k.invoice_id and status <> 'draft';
  if not found then return null; end if;
  update horsegpt.invoice_links set opened_at = coalesce(opened_at, now()) where id = k.id;
  return jsonb_build_object('kind', i.kind, 'number', i.number, 'status', i.status, 'issued_on', i.issued_on, 'due_on', i.due_on, 'paid_on', i.paid_on, 'notes', i.notes,
    'barn', (select p.name from horsegpt.profiles p where p.id = i.barn_id), 'client', coalesce((select c.name from horsegpt.money_clients c where c.id = i.client_id), horsegpt.display_name(i.client_user_id)),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'unit_cents', l.unit_cents, 'amount_cents', l.amount_cents) order by l.created_at, l.id) from horsegpt.invoice_lines l where l.invoice_id = i.id), '[]'::jsonb),
    'balance_cents', horsegpt.invoice_balance(i.id));
end $$;

revoke all on function horsegpt.money_payment_lock_guard(), horsegpt.money_paid_in_closed(uuid), horsegpt.money_invoice_line_lock_guard(), horsegpt.money_invoice_lock_guard(), horsegpt.invoice_pay_notes(uuid), horsegpt.invoice_card_paid(uuid, bigint, date, text), horsegpt.money_estimate_never_late(), horsegpt.money_notice_needs_person(), horsegpt.invoice_paid_row(), horsegpt.invoice_mine(uuid), horsegpt.invoice_balance(uuid), horsegpt.invoice_pay_add(uuid, bigint, date, text, text),
  horsegpt.invoice_pay_drop(uuid), horsegpt.invoice_save(uuid, jsonb), horsegpt.invoice_copy(uuid), horsegpt.estimate_answer(uuid, boolean), horsegpt.invoice_remind(uuid), horsegpt.invoice_late_fee(uuid, bigint),
  horsegpt.invoice_link_make(uuid), horsegpt.invoice_by_link(text, text) from public, anon, authenticated;
grant execute on function horsegpt.invoice_pay_notes(uuid), horsegpt.invoice_pay_add(uuid, bigint, date, text, text), horsegpt.invoice_pay_drop(uuid), horsegpt.invoice_save(uuid, jsonb), horsegpt.invoice_copy(uuid), horsegpt.estimate_answer(uuid, boolean),
  horsegpt.invoice_remind(uuid), horsegpt.invoice_late_fee(uuid, bigint), horsegpt.invoice_link_make(uuid) to authenticated;
grant execute on function horsegpt.invoice_card_paid(uuid, bigint, date, text), horsegpt.invoice_by_link(text, text), horsegpt.invoice_balance(uuid) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('money_clients', 'id', '{id}', 'financial_ledger_entry', 'money_client', null, null, 'created_by', 'belongs_to', true, true, 'A client without an account, made a node when first looked up'),
  ('invoice_payments', 'id', '{id}', 'financial_ledger_entry', 'invoice_payment', null, null, 'created_by', 'belongs_to', true, true, 'A payment on an invoice, made a node when first looked up'),
  ('invoice_links', 'id', '{id}', 'financial_ledger_entry', 'invoice_link', null, null, 'created_by', 'belongs_to', true, true, 'A private link to an invoice, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger money_clients_node after delete on horsegpt.money_clients for each row execute function core.sync_node_trigger();
create trigger invoice_payments_node after delete on horsegpt.invoice_payments for each row execute function core.sync_node_trigger();
create trigger invoice_links_node after delete on horsegpt.invoice_links for each row execute function core.sync_node_trigger();
