-- Yalls Cash: what the wallet shows a member, what a linked parent sees, and what staff see. Reads only, except that opening
-- the wallet makes the member's empty wallet row and files them under the person who invited them.
-- Undo: web/supabase/undo/UNDO_20261225102000_horsegpt_cash_views.sql

-- Real earnings owed to this member, from every place earnings are kept. Test sales are left out.
create or replace function horsegpt.cash_earnings(p_user uuid)
returns table(id uuid, cents integer, what text, state text, at timestamptz, ready_on date)
language sql stable security definer set search_path = '' as $$
  select a.id, a.amount_cents, 'Someone you invited paid for something',
         case when a.status = 'paid' then 'paid' when a.status = 'payable' or a.hold_until <= now() then 'ready' else 'waiting' end, a.created_at, a.hold_until::date
    from horsegpt.affiliate_ledger a where a.payee_id = p_user and a.status in ('held', 'payable', 'paid')
  union all
  select e.id, e.net_cents, e.item_title,
         case when e.paid_out_at is not null then 'paid' when e.available_on <= current_date then 'ready' else 'waiting' end, e.created_at, e.available_on
    from horsegpt.creator_earnings e where e.payee_id = p_user and not e.test_mode
  union all
  select l.id, l.amount_cents, 'Someone you invited paid for something',
         case when l.paid_out_at is not null then 'paid' when l.available_on <= current_date then 'ready' else 'waiting' end, l.created_at, l.available_on
    from horsegpt.learn_affiliate_earnings l where l.payee_id = p_user and not l.test_mode;
$$;
revoke all on function horsegpt.cash_earnings(uuid) from public, anon, authenticated;

create or replace function horsegpt.cash_open()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := horsegpt.cash_caller(); v_by uuid; w horsegpt.cash_wallets%rowtype;
begin
  perform horsegpt.lane4_ensure_wallet();
  -- The old wallet screen filed every visitor under nobody, so the person who invited them would never have been paid.
  select a.invited_by into v_by from horsegpt.accounts a where a.user_id = v_me and a.invited_by <> v_me;
  if v_by is not null then
    perform horsegpt.lane4_bind_downline(v_me, v_by, 'person');
    update horsegpt.affiliate_downline set inviter_identity_id = v_by where member_identity_id = v_me and inviter_identity_id is null;
  end if;
  perform horsegpt.lane4_track_1099(v_me, 0);
  select * into w from horsegpt.cash_wallets where owner_id = v_me;
  return jsonb_build_object(
    'set_up', w.partner_account is not null,
    'balance_cents', coalesce(horsegpt.cash_spendable(v_me), 0),
    'balance_at', w.partner_balance_at,
    'waiting_cents', (select coalesce(sum(e.cents) filter (where e.state = 'waiting'), 0) from horsegpt.cash_earnings(v_me) e),
    'ready_cents', (select coalesce(sum(e.cents) filter (where e.state = 'ready'), 0) from horsegpt.cash_earnings(v_me) e),
    'money_on', coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'cash_money_on'), false),
    'old_enough', horsegpt.cash_old_enough(v_me),
    'send_age', horsegpt.setting_int('cash_send_age'),
    'request_max_cents', horsegpt.setting_int('cash_request_max_cents'),
    'send_max_cents', horsegpt.setting_int('cash_send_max_cents'),
    'split_people', horsegpt.setting_int('cash_split_people'),
    'request_days', horsegpt.setting_int('cash_request_days'),
    'note_letters', horsegpt.setting_int('cash_note_letters'),
    'notice', (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'cash_notice'));
end $$;
revoke all on function horsegpt.cash_open() from public, anon;
grant execute on function horsegpt.cash_open() to authenticated;

-- Requests still waiting, both ways. A split shows everyone in it until the last one is finished.
create or replace function horsegpt.cash_waiting()
returns table(id uuid, split_id uuid, split_total integer, mine boolean, name text, handle text, cents integer, note text, state text, at timestamptz, ends_at timestamptz, remind_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select horsegpt.cash_caller() as id),
  live as (select q.* from horsegpt.cash_requests q, me where me.id in (q.asker_id, q.payer_id) and q.status in ('open', 'paying') and (q.status = 'paying' or q.expires_at > now()))
  select q.id, case when q.asker_id = me.id then q.split_id end, case when q.asker_id = me.id then s.total_cents end, q.asker_id = me.id,
         coalesce(horsegpt.safe_name(o.user_id), 'Closed account'), o.public_handle, q.amount_cents, q.note,
         case when q.status = 'open' and q.expires_at <= now() then 'ran_out' else q.status end, q.created_at, q.expires_at,
         coalesce(q.reminded_at, q.created_at) + make_interval(hours => horsegpt.setting_int('cash_remind_hours'))
    from me join horsegpt.cash_requests q on me.id in (q.asker_id, q.payer_id)
    left join horsegpt.cash_splits s on s.id = q.split_id
    left join horsegpt.accounts o on o.user_id = case when q.asker_id = me.id then q.payer_id else q.asker_id end
   where q.id in (select l.id from live l) or (q.asker_id = me.id and q.split_id in (select l.split_id from live l where l.asker_id = me.id))
   order by q.created_at desc, q.id;
$$;
revoke all on function horsegpt.cash_waiting() from public, anon;
grant execute on function horsegpt.cash_waiting() to authenticated;

-- Everything finished or sent, newest first. The next page starts after the last line's time and id.
create or replace function horsegpt.cash_history(p_before timestamptz, p_before_id uuid, p_limit integer)
returns table(id uuid, kind text, name text, handle text, cents integer, note text, state text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select horsegpt.cash_caller() as id),
  lines as (
    select t.id, case when t.from_owner_id = me.id then 'sent' else 'got' end as kind,
           case when t.from_owner_id = me.id then t.to_owner_id else t.from_owner_id end as other, null::text as label,
           t.amount_cents as cents, t.note, t.status as state, t.created_at as at
      from horsegpt.cash_transfers t, me where t.accepted_at is not null and (t.from_owner_id = me.id or (t.to_owner_id = me.id and t.status = 'released'))
    union all
    select q.id, case when q.asker_id = me.id then 'asked' else 'was_asked' end,
           case when q.asker_id = me.id then q.payer_id else q.asker_id end, null, q.amount_cents, q.note,
           case when q.status = 'open' then 'ran_out' else q.status end, coalesce(q.answered_at, q.expires_at)
      from horsegpt.cash_requests q, me where me.id in (q.asker_id, q.payer_id) and q.status <> 'paying' and (q.status <> 'open' or q.expires_at <= now())
    union all
    select e.id, 'earned', null, e.what, e.cents, null, e.state, e.at from me, horsegpt.cash_earnings(me.id) e)
  select l.id, l.kind, case when l.kind = 'earned' then l.label else coalesce(horsegpt.safe_name(l.other), 'Closed account') end,
         a.public_handle, l.cents, l.note, l.state, l.at
    from lines l left join horsegpt.accounts a on a.user_id = l.other
   where p_before is null or (l.at, l.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid))
   order by l.at desc, l.id desc limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;
revoke all on function horsegpt.cash_history(timestamptz, uuid, integer) from public, anon;
grant execute on function horsegpt.cash_history(timestamptz, uuid, integer) to authenticated;

-- One person, before asking or sending: their name and whether each is allowed.
create or replace function horsegpt.cash_person(p_handle text)
returns table(handle text, name text, can_ask text, can_send text)
language sql stable security definer set search_path = '' as $$
  select a.public_handle, horsegpt.safe_name(a.user_id), horsegpt.dm_can_message(a.user_id),
         case when horsegpt.dm_can_message(a.user_id) <> 'ok' then horsegpt.dm_can_message(a.user_id)
              when not horsegpt.cash_old_enough(a.user_id) or not horsegpt.cash_old_enough(me.id) then 'too_young' else 'ok' end
    from (select horsegpt.cash_caller() as id) me, horsegpt.accounts a where a.user_id = horsegpt.member_by_handle(p_handle);
$$;
revoke all on function horsegpt.cash_person(text) from public, anon;
grant execute on function horsegpt.cash_person(text) to authenticated;

-- Staff: how the wallet is doing. Totals, and the payments the partner hasn't answered or said no to.
create or replace function horsegpt.admin_cash()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'money_on', coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'cash_money_on'), false),
    'wallets', (select count(*) from horsegpt.cash_wallets),
    'set_up', (select count(*) from horsegpt.cash_wallets where partner_account is not null),
    'open_requests', (select count(*) from horsegpt.cash_requests where status = 'open' and expires_at > now()),
    'open_cents', (select coalesce(sum(amount_cents), 0) from horsegpt.cash_requests where status = 'open' and expires_at > now()),
    'sent_cents', (select coalesce(sum(amount_cents), 0) from horsegpt.cash_transfers where accepted_at is not null and status = 'released'),
    'uneven_books', (select count(*) from horsegpt.lane4_reconcile_ledger() b where not b.balanced),
    'pool_bps', horsegpt.setting_int('learn_affiliate_pool_bps'),
    'level_bps', (select s.value from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps'),
    'stuck', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'from', horsegpt.display_name(t.from_owner_id), 'to', horsegpt.display_name(t.to_owner_id),
                       'cents', t.amount_cents, 'state', t.status, 'why', t.failure, 'at', t.created_at) order by t.created_at desc), '[]'::jsonb)
                from (select * from horsegpt.cash_transfers where accepted_at is not null and status in ('pending', 'failed') order by created_at desc limit 50) t),
    -- The newest lines in the books, so staff pick a sale instead of typing its number. A member's payment is not a sale to undo.
    'books', (select coalesce(jsonb_agg(jsonb_build_object('id', b.tx_id, 'cents', b.cents, 'at', b.at, 'undone', b.undone,
                       'what', case when b.is_undo then 'undo' when o.id is not null then 'sale' when c.id is not null then 'payment' else 'other' end,
                       'who', case when o.id is not null then horsegpt.display_name(o.buyer_id) || ' to ' || horsegpt.display_name(o.seller_id)
                                   when c.id is not null then horsegpt.display_name(c.from_owner_id) || ' to ' || horsegpt.display_name(c.to_owner_id) end) order by b.at desc), '[]'::jsonb)
                from (select e.tx_id, sum(e.debit_cents) as cents, min(e.created_at) as at, bool_or(e.reverses_tx is not null) as is_undo,
                             exists (select 1 from horsegpt.ledger_entries x where x.reverses_tx = e.tx_id) as undone
                        from horsegpt.ledger_entries e
                       where not exists (select 1 from horsegpt.cash_transfers k where k.id = e.tx_id and k.accepted_at is null)
                       group by e.tx_id order by min(e.created_at) desc limit 50) b
                left join horsegpt.tradingpost_orders o on o.id = b.tx_id left join horsegpt.cash_transfers c on c.id = b.tx_id));
end $$;
revoke all on function horsegpt.admin_cash() from public, anon;
grant execute on function horsegpt.admin_cash() to authenticated;

-- A linked parent also sees the teen's money requests and payments (MINORS-1). The rest of this function is unchanged.
CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_activity(p_teen uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(kind text, at timestamp with time zone, ref uuid, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    -- The newest of each kind, so a busy group never pushes who the teen follows off the page.
    select y.kind, y.at, y.ref, y.detail from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select 'follows'::text as kind, f.created_at as at, f.target_id as ref,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '') as detail
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, left(coalesce(p.body, ''), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g
        join horsegpt.group_members gm on gm.group_id = g.group_id and gm.user_id = p_teen and gm.status = 'active'
       where g.sender_link <> v_t and g.hidden_at is null
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.hidden_at is null
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or horsegpt._barn_access(p_teen, m.barn_id, 'team'))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
      union all
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;
