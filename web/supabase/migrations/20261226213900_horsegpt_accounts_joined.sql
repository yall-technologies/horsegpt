-- Accounts and plans together with Horse Health, Messages and Directory.
-- 1) "Download my data" holds what Accounts, Plans, Invites and the cards keep about a member (accounts_my_data). The functions it shares with other apps are in 20261226214000.
-- 2) Deleting an account also works for somebody who owns a barn, a group or a horse and is named twice on it, and a hidden review stays hidden when the staff member who hid it goes.
-- 3) The history of a care record and a fever watch on somebody else's horse go to the horse's owner with the record, instead of being deleted with the person who typed them.
-- Nothing here deletes anybody; the nightly job stays off. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226213900_horsegpt_accounts_joined.sql

-- What these apps keep about the signed-in member. Earnings never say who paid, or for what.
create or replace function horsegpt.accounts_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then return '{}'; end if;
  return jsonb_build_object(
    'invite_earnings_from_plans', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'level', x.tier, 'earned_by', horsegpt.display_name(x.affiliate_id), 'paid_to_me', x.payee_id is not distinct from v_me, 'kind', x.entry_kind, 'amount_cents', x.amount_cents, 'currency', x.currency, 'ready_on', x.available_on, 'practice', x.test_mode, 'paid_out_at', x.paid_out_at, 'at', x.created_at)) from horsegpt.plan_affiliate_earnings x where v_me in (x.affiliate_id, x.payee_id)), '[]'),
    'cards', coalesce((select jsonb_agg(to_jsonb(x) - array['user_id', 'trigger_id', 'dedupe_key', 'channel']) from horsegpt.proactive_nudges x where x.user_id = v_me), '[]'),
    'card_choices', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.proactive_opt_in x where x.user_id = v_me), '[]'),
    'earned_questions', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.answer_reward_credits x where x.user_id = v_me), '[]'),
    'page_helpers', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.my_helpers() x), '[]'),
    'parent_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.my_parent_links() x), '[]'),
    'teen_locks_i_set', coalesce((select jsonb_agg(jsonb_build_object('teen', horsegpt.display_name(x.minor_id), 'messages', x.dm_locked, 'live', x.live_locked, 'follows', x.follow_locked)) from horsegpt.safety_guardian_controls x where x.guardian_id = v_me), '[]'),
    'child_agreements', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.my_child_consents() x), '[]'),
    'children_taken_off', coalesce((select jsonb_agg(jsonb_build_object('child_id', c.id, 'first_name', c.first_name, 'last_name', c.last_name, 'taken_off_at', g.ended_at)) from horsegpt_lockbox.child_riders c join horsegpt_lockbox.guardian_links g on g.child_id = c.id and g.end_reason = 'removed' where c.guardian_link = v_link), '[]'));
end $$;

-- Runs after horsegpt_account_going and horsegpt_records_stay (triggers run in name order), so signed papers, money lines and other people's records are already untied or handed over.
create or replace function horsegpt._things_go()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_was text := coalesce(nullif(current_setting('horsegpt.account_going', true), ''), 'off');
begin
  perform set_config('horsegpt.account_going', 'on', true);
  update horsegpt.biz_reviews x set hidden_by = null where x.hidden_by = old.id;
  -- A removed record can still be put back, so the copy inside its history names the new keeper too.
  update horsegpt.care_record_history x set written_by = a.owner_id,
         before = x.before || jsonb_build_object('created_by', a.owner_id),
         linked = case when jsonb_typeof(x.linked -> 'event') = 'object' and x.linked #>> '{event,created_by}' = old.id::text then jsonb_set(x.linked, '{event,created_by}', to_jsonb(a.owner_id)) else x.linked end
    from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.written_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.health_watches x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  -- A paid plan stays on the books without its checkout. Said here because the database may empty the two links to the account before the checkout goes, and then it stops.
  update horsegpt.subscriptions s set intent_id = null from horsegpt.checkout_intents i where i.id = s.intent_id and old.id in (i.account_id, i.beneficiary_id);
  -- What they own goes first, each in its own step: rows on it can name the same person twice, and the removal stopped on those.
  -- What can't stand without the horse goes before the horse: a planned cross, a group of co-owners, an ad, and a breeding with no other member's horse in it.
  delete from horsegpt.planned_crosses c where c.owner_id = old.id;
  delete from horsegpt.breedings b where b.created_by = old.id
      or old.id in (select a.owner_id from horsegpt.animals a where a.id in (b.mare_animal_id, b.stallion_animal_id))
         and not exists (select 1 from horsegpt.animals a where a.id in (b.mare_animal_id, b.stallion_animal_id) and a.owner_id is distinct from old.id);
  delete from horsegpt.groups g where g.owner_id = old.id;
  update horsegpt.groups g set kind = 'other', animal_id = null from horsegpt.animals a where g.kind = 'ownership' and a.id = g.animal_id and a.owner_id = old.id;  -- a co-owner's group keeps its people and words
  delete from horsegpt.listings l where l.seller_id = old.id;
  delete from horsegpt.profiles p where p.owner_id = old.id;
  delete from horsegpt.animals an where an.owner_id = old.id;
  perform set_config('horsegpt.account_going', v_was, true);
  return old;
end $$;
create trigger horsegpt_things_go before delete on auth.users for each row execute function horsegpt._things_go();

-- One call saves every setup answer and skip. Each item still goes through setup_answer, so the same caps and checks apply.
create or replace function horsegpt.setup_answers_batch(p_answers jsonb, p_estimated_total integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a jsonb; v_status text; v_all boolean := true;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  for a in select value from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb)) loop
    begin
      select s.status into v_status from horsegpt.setup_answer(a ->> 'question', a -> 'answer', coalesce((a ->> 'skip')::boolean, false), p_estimated_total) s;
      if v_status = 'capped' then v_all := false; end if;
    exception when others then
      if sqlerrm ~* 'does not exist|could not find' then return jsonb_build_object('all_saved', false, 'missing', true); end if;
      v_all := false;
    end;
  end loop;
  return jsonb_build_object('all_saved', v_all, 'missing', false);
end $$;

revoke all on function horsegpt.accounts_my_data(), horsegpt._things_go(), horsegpt.setup_answers_batch(jsonb, integer) from public, anon, authenticated;
grant execute on function horsegpt.setup_answers_batch(jsonb, integer) to authenticated;
