-- What Money keeps about a member, for "Download my data" (money_my_data). The functions it shares with other apps are in 20261226214000. Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226211900_horsegpt_money_joined.sql

-- What Money keeps about the signed-in member. "Own barn" is a page they own: managers and staff don't get a barn's books, and somebody who may only look gets
-- the row that says so, not the books. A crew member doesn't get their row, because the app doesn't show it to them. Another person shows by name, never by id.
-- A code, a card company's id and the barn's private note on a payment stay out, and so do the words of a cost whose health record its owner keeps private.
create or replace function horsegpt.money_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_own uuid[]; who constant text[] := array['created_by', 'owner_id', 'user_id', 'viewer_id', 'client_user_id', 'worker_id'];
begin
  if v_me is null then return '{}'; end if;
  v_own := array(select p.id from horsegpt.profiles p where p.owner_id = v_me);
  return jsonb_build_object(
    'money_spent', coalesce((select jsonb_agg(to_jsonb(x) - who - case when x.created_by <> v_me and horsegpt.money_kept(x.id) then array['vendor', 'notes', 'animal_id', 'care_record_id'] else '{}'::text[] end
        || jsonb_build_object('horses', (select jsonb_agg(jsonb_build_object('animal_id', s.animal_id, 'amount_cents', s.amount_cents)) from horsegpt.expense_splits s where s.expense_id = x.id and case when x.created_by <> v_me and horsegpt.money_kept(x.id) then array['vendor', 'notes', 'animal_id', 'care_record_id'] else '{}'::text[] end = '{}'))) from horsegpt.expenses x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_in', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barnledger_entries x where (x.barn_uuid is null and x.owner_id = v_me or x.barn_uuid = any (v_own))), '[]'),
    'money_categories', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barnledger_categories x where (x.barn_id is null and x.owner_id = v_me or x.barn_id = any (v_own))), '[]'),
    'money_miles', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barnledger_mileage x where x.owner_id = v_me), '[]'),
    'money_closed_through', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.money_locks x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_bills', coalesce((select jsonb_agg(to_jsonb(x) - who - 'old_key' || jsonb_build_object('horses', (select jsonb_agg(h.animal_id) from horsegpt.money_bill_horses h where h.bill_id = x.id))) from horsegpt.money_bills x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_budgets', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.money_budgets x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_goals', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('set_aside', (select jsonb_agg(to_jsonb(g) - who - 'goal_id') from horsegpt.money_goal_adds g where g.goal_id = x.id))) from horsegpt.money_goals x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_own_and_owe', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.money_assets x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_not_added', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.money_skips x where x.created_by = v_me), '[]'))
  || jsonb_build_object(
    'money_crew', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object(
        'work', (select jsonb_agg(to_jsonb(w) - who - 'crew_id') from horsegpt.money_work w where w.crew_id = x.id),
        'paid', (select jsonb_agg(to_jsonb(r) - who - 'crew_id') from horsegpt.crewpay_runs r where r.crew_id = x.id))) from horsegpt.money_crew x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_policies', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('claims', (select jsonb_agg(to_jsonb(c) - who - 'policy_id') from horsegpt.money_claims c where c.policy_id = x.id))) from horsegpt.stablecover_policies x where (x.barn_id is null and x.owner_id = v_me or x.barn_id = any (v_own))), '[]'),
    'money_clients', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.money_clients x where x.barn_id = any (v_own)), '[]'),
    'money_invoices_sent', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('client', horsegpt.display_name(x.client_user_id),
        'lines', (select jsonb_agg(to_jsonb(l) - 'invoice_id') from horsegpt.invoice_lines l where l.invoice_id = x.id),
        'payments', (select jsonb_agg(to_jsonb(p) - who - array['invoice_id', 'card_ref']) from horsegpt.invoice_payments p where p.invoice_id = x.id),
        'links', (select jsonb_agg(to_jsonb(k) - who - array['invoice_id', 'code_hash']) from horsegpt.invoice_links k where k.invoice_id = x.id))) from horsegpt.client_invoices x where x.barn_id = any (v_own)), '[]'),
    'money_invoices_to_me', coalesce((select jsonb_agg(to_jsonb(x) - who - 'reminded_at' || jsonb_build_object('from', (select b.name from horsegpt.profiles b where b.id = x.barn_id),
        'lines', (select jsonb_agg(to_jsonb(l) - array['invoice_id', 'expense_id', 'care_record_id']) from horsegpt.invoice_lines l where l.invoice_id = x.id),
        'payments', (select jsonb_agg(to_jsonb(p) - who - array['invoice_id', 'card_ref', 'note']) from horsegpt.invoice_payments p where p.invoice_id = x.id))) from horsegpt.client_invoices x where x.client_user_id = v_me and x.status <> 'draft'), '[]'),
    'money_co_owners_owe_me', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.money_shares x join horsegpt.expenses e on e.id = x.expense_id where (e.barn_id is null and e.created_by = v_me or e.barn_id = any (v_own))), '[]'),
    'money_i_owe_co_owners', coalesce((select jsonb_agg(to_jsonb(x) - who - 'expense_id' || jsonb_build_object('to', horsegpt.display_name(x.created_by))) from horsegpt.money_shares x where x.user_id = v_me), '[]'),
    'money_who_may_look', coalesce((select jsonb_agg(to_jsonb(x) - who - 'code_hash' || jsonb_build_object('who', horsegpt.display_name(x.viewer_id))) from horsegpt.money_viewers x where (x.barn_id is null and x.created_by = v_me or x.barn_id = any (v_own))), '[]'),
    'money_books_i_may_look_at', coalesce((select jsonb_agg(to_jsonb(x) - who - array['code_hash', 'label'] || jsonb_build_object('from', horsegpt.display_name(x.created_by))) from horsegpt.money_viewers x where x.viewer_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.money_my_data() from public, anon, authenticated;
