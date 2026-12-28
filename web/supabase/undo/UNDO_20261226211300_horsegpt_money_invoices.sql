-- Undo of 20261226211300_horsegpt_money_invoices.sql. Put the older web version back first.
-- Stops when an invoice is made out to a client without an account: the older version can't show those. Cancel and delete them by hand first.
delete from core.node_sources where home_table in ('money_clients', 'invoice_payments', 'invoice_links');
drop trigger if exists client_invoices_outside_check on horsegpt.client_invoices;
drop trigger if exists client_invoices_estimate on horsegpt.client_invoices;
drop trigger if exists client_invoices_paid_row on horsegpt.client_invoices;
drop trigger if exists client_invoices_lock on horsegpt.client_invoices;
drop trigger if exists invoice_lines_lock on horsegpt.invoice_lines;
drop trigger if exists care_notifications_person on horsegpt.care_notifications;
drop function if exists horsegpt.invoice_by_link(text, text);
drop function if exists horsegpt.invoice_link_make(uuid);
drop function if exists horsegpt.invoice_late_fee(uuid, bigint);
drop function if exists horsegpt.invoice_remind(uuid);
drop function if exists horsegpt.estimate_answer(uuid, boolean);
drop function if exists horsegpt.invoice_copy(uuid);
drop function if exists horsegpt.invoice_save(uuid, jsonb);
drop function if exists horsegpt.invoice_pay_drop(uuid);
drop function if exists horsegpt.invoice_pay_add(uuid, bigint, date, text, text);
drop function if exists horsegpt.invoice_card_paid(uuid, bigint, date, text);
drop function if exists horsegpt.invoice_pay_notes(uuid);
drop function if exists horsegpt.money_invoice_lock_guard();
drop function if exists horsegpt.money_invoice_line_lock_guard();
drop function if exists horsegpt.money_paid_in_closed(uuid);
drop function if exists horsegpt.invoice_mine(uuid);
drop function if exists horsegpt.invoice_paid_row();
drop function if exists horsegpt.invoice_balance(uuid);
drop function if exists horsegpt.money_notice_needs_person();
drop function if exists horsegpt.money_estimate_never_late();
drop table if exists horsegpt.invoice_links;
drop table if exists horsegpt.invoice_payments;
drop function if exists horsegpt.money_payment_lock_guard();
alter table horsegpt.client_invoices drop constraint if exists client_invoices_one_client;
alter table horsegpt.client_invoices alter column client_user_id set not null;
alter table horsegpt.client_invoices drop column if exists client_id, drop column if exists kind, drop column if exists answer, drop column if exists answered_at, drop column if exists reminded_at;
drop table if exists horsegpt.money_clients;
CREATE OR REPLACE FUNCTION horsegpt.check_client_on_team()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt._barn_access(new.client_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the client to the barn first' using errcode = '22023';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.invoice_send(p_invoice uuid, p_due_on date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i horsegpt.client_invoices%rowtype; v_ev uuid; v_due date;
begin
  select * into i from horsegpt.client_invoices where id = p_invoice for update;
  if not found or not horsegpt.barn_can(i.barn_id, 'money') then
    raise exception 'HG_NOT_ALLOWED: sending invoices needs money access' using errcode = '42501';
  end if;
  if i.status <> 'draft' then raise exception 'HG_NOT_DRAFT: this invoice was already sent' using errcode = '22023'; end if;
  v_due := coalesce(p_due_on, i.due_on, current_date + 15);
  update horsegpt.client_invoices set status = 'sent', issued_on = current_date, due_on = v_due,
         number = coalesce(number, to_char(current_date, 'YYYYMM') || '-' || upper(left(replace(id::text, '-', ''), 6)))
   where id = i.id;
  insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, assignees,
                                        source_table, source_id)
  values ((select auth.uid()), i.barn_id, 'money', 'invoice_due', 'Invoice due', v_due::timestamp at time zone 'UTC', true,
          array[i.client_user_id], 'client_invoices', i.id)
  returning id into v_ev;
  return v_ev;
end $function$;
