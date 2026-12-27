-- Undo of 20261226211100_horsegpt_money_books.sql. Put the older web version back first. Undo the later Money files before this one.
delete from core.node_sources where home_table in ('money_viewers', 'money_locks');
drop trigger if exists expenses_lock on horsegpt.expenses;
drop trigger if exists expenses_horse on horsegpt.expenses;
drop trigger if exists expense_splits_lock on horsegpt.expense_splits;
drop trigger if exists expense_splits_horse on horsegpt.expense_splits;
drop trigger if exists barnledger_entries_lock on horsegpt.barnledger_entries;
drop trigger if exists barnledger_entries_touch on horsegpt.barnledger_entries;
drop trigger if exists expenses_category on horsegpt.expenses;
drop trigger if exists barnledger_entries_category on horsegpt.barnledger_entries;
create or replace function horsegpt.lane4_barn_pnl(p_owner uuid, p_from date, p_to date)
returns table (horse_uuid uuid, income_cents bigint, expense_cents bigint) language sql stable security definer set search_path to '' as $function$
  select e.horse_uuid,
         coalesce(sum(case when c.kind = 'income' then e.amount_cents else 0 end), 0),
         coalesce(sum(case when c.kind = 'expense' then e.amount_cents else 0 end), 0)
    from horsegpt.barnledger_entries e
    join horsegpt.barnledger_categories c on c.category_key = e.category_key
   where e.owner_id = p_owner and horsegpt.is_self_or_admin(p_owner)
     and e.occurred_on between p_from and p_to
   group by e.horse_uuid;
$function$;
create or replace function horsegpt.lane4_tax_package(p_owner uuid, p_year integer)
returns table (category_key text, amount_cents bigint, disclaimer text) language sql stable security definer set search_path to '' as $function$
  select e.category_key, coalesce(sum(e.amount_cents), 0),
         'tax helper is not tax advice'::text
    from horsegpt.barnledger_entries e
   where e.owner_id = p_owner and horsegpt.is_self_or_admin(p_owner)
     and extract(year from e.occurred_on) = p_year
   group by e.category_key;
$function$;
drop policy if exists barnledger_entries_in_barn on horsegpt.barnledger_entries;
drop policy if exists barnledger_entries_books on horsegpt.barnledger_entries;
drop policy if exists barnledger_entries_add on horsegpt.barnledger_entries;
drop policy if exists barnledger_entries_change on horsegpt.barnledger_entries;
drop policy if exists barnledger_entries_drop on horsegpt.barnledger_entries;
drop policy if exists barnledger_categories_private on horsegpt.barnledger_categories;
drop policy if exists barnledger_categories_add on horsegpt.barnledger_categories;
drop policy if exists barnledger_categories_change on horsegpt.barnledger_categories;
revoke insert, update, delete on horsegpt.barnledger_entries from authenticated;
revoke insert, update on horsegpt.barnledger_categories from authenticated;
revoke select, insert, update, delete on horsegpt.barnledger_categories from service_role;
drop function if exists horsegpt.money_my_books();
drop function if exists horsegpt.money_viewer_end(uuid);
drop function if exists horsegpt.money_viewer_accept(text);
drop function if exists horsegpt.money_viewer_code(uuid, text, text);
drop function if exists horsegpt.money_close(uuid, date);
drop function if exists horsegpt.money_category_guard();
drop function if exists horsegpt.money_keeper(uuid, uuid);
drop function if exists horsegpt.money_lock_guard();
drop function if exists horsegpt.money_split_lock_guard();
drop function if exists horsegpt.money_horse_guard();
drop function if exists horsegpt.money_locked(uuid, uuid, date);
drop table if exists horsegpt.money_locks;
drop table if exists horsegpt.money_viewers;
drop function if exists horsegpt.money_horse_ok(uuid, uuid);
drop function if exists horsegpt.money_can(uuid, uuid, boolean);
drop index if exists horsegpt.expenses_source_once;
drop index if exists horsegpt.barnledger_entries_source_once;
drop index if exists horsegpt.barnledger_entries_barn_idx;
alter table horsegpt.expenses drop column if exists category_id, drop column if exists business_pct, drop column if exists paid_how, drop column if exists source_table, drop column if exists source_id;
alter table horsegpt.barnledger_entries drop column if exists payer, drop column if exists paid_how, drop column if exists source_table, drop column if exists source_id, drop column if exists updated_at;
delete from horsegpt.barnledger_categories where category_key not in ('board', 'sale', 'lesson', 'feed', 'vet', 'farrier', 'mileage');
update horsegpt.barnledger_categories c set label = v.label from (values ('feed', 'Feed'), ('vet', 'Veterinary')) v (category_key, label) where c.category_key = v.category_key;
alter table horsegpt.barnledger_categories drop constraint if exists barnledger_categories_words, drop constraint if exists barnledger_categories_base;
alter table horsegpt.barnledger_categories drop column if exists owner_id, drop column if exists barn_id, drop column if exists base_kind, drop column if exists tax_line, drop column if exists sort;
drop function if exists horsegpt.money_category_room();
