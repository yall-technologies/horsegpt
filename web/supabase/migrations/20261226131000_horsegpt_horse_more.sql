-- More of My Horses: a card's pedigree as a picture, pages for names in pedigrees, the weekly page, the days to appeal a claim as an Admin setting,
-- and a parent's yes when a teen sells a horse. The parent's yes starts OFF: until Admin turns it on, sales work as before. Additive.
-- Undo: web/supabase/undo/UNDO_20261226131000_horsegpt_horse_more.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_named_pages_on', 'true'::jsonb, false, true, 'On: a name in a pedigree opens a page about that name, with horses it might be and its foals. Off: it opens the horse search.', 'boolean', null, null, null, false, 'Pages for names in pedigrees', 'Horses', null),
  ('horse_week_on', 'true'::jsonb, false, true, 'On: owners get a page with what happened to their horses this week and what is coming up. Off: the page and its links are hidden.', 'boolean', null, null, null, false, 'Your horses this week', 'Horses', null),
  ('horse_week_days', '7'::jsonb, false, true, 'How many days back and ahead the weekly page looks.', 'integer', 1, 60, null, false, 'Days on the weekly page', 'Horses', 'days'),
  ('claim_appeal_days', '10'::jsonb, false, true, 'How many days after a decision someone can appeal a claim about a record.', 'integer', 1, 365, null, false, 'Days to appeal a claim', 'Records', 'days'),
  ('horse_sale_needs_parent', 'false'::jsonb, false, true, 'On: when the seller of a horse is under 18 and has a linked parent, one parent says yes before the horse changes hands. Off: the seller and the buyer are enough.', 'boolean', null, null, null, false, 'A parent says yes to a teen''s horse sale', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, case s.key when 'horse_named_pages_on' then 'my-horses' when 'horse_week_on' then 'my-horses' when 'horse_week_days' then 'my-horses' when 'claim_appeal_days' then 'trust-safety' when 'horse_sale_needs_parent' then 'my-horses' end, s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else '{}'::jsonb end, s.unit, s.label, s.description,
       case s.key when 'horse_named_pages_on' then 'low' when 'horse_week_on' then 'low' when 'horse_week_days' then 'low' when 'claim_appeal_days' then 'medium' when 'horse_sale_needs_parent' then 'high' end
  from horsegpt.system_settings s
 where s.key in ('horse_named_pages_on', 'horse_week_on', 'horse_week_days', 'claim_appeal_days', 'horse_sale_needs_parent')
on conflict (key) do nothing;

-- The ancestors an open card may show: only when its maker ticked sire and dam, and only what is written on this horse itself.
create or replace function horsegpt.horse_card_pedigree(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', coalesce(a.barn_name, a.name), 'registry_ref', a.registry_ref,
           'rows', coalesce((select jsonb_agg(jsonb_build_object('side', r.side, 'name', r.name, 'registry_id', r.registry_id)) from (
              select x.side, coalesce(x.parent_name, case x.side when 'sire' then a.sire when 'dam' then a.dam end) as name, x.parent_registry_id as registry_id from horsegpt.animal_parentage x where x.animal_id = a.id
              union all select 'sire', a.sire, null where nullif(btrim(coalesce(a.sire, '')), '') is not null and not exists (select 1 from horsegpt.animal_parentage x where x.animal_id = a.id and x.side = 'sire')
              union all select 'dam', a.dam, null where nullif(btrim(coalesce(a.dam, '')), '') is not null and not exists (select 1 from horsegpt.animal_parentage x where x.animal_id = a.id and x.side = 'dam')) r), '[]'::jsonb))
    from horsegpt.horse_cards c join horsegpt.animals a on a.id = c.animal_id
   where c.token = p_token and 'pedigree' = any (c.parts) and c.stopped_at is null and c.ends_on >= current_date and a.hidden_at is null
     and horsegpt.horse_card_stands(c.id) and horsegpt.horse_switch('horse_cards_on');
$$;

-- The linked parents of a seller under 18, while the switch is on. One yes from any of them is enough. Nobody is asked when a parent is the buyer.
create or replace function horsegpt.sale_parents(p_seller uuid, p_buyer uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  with parents as (
    select distinct gl.user_id as id from horsegpt_lockbox.links l
      join horsegpt_lockbox.guardian_links g on g.minor_link = l.link_id and g.approved_at is not null and g.ended_at is null
      join horsegpt_lockbox.links gl on gl.link_id = g.guardian_link
     where l.user_id = p_seller and horsegpt.is_minor_account(p_seller) and coalesce(horsegpt.account_active(gl.user_id), false))
  select p.id from parents p
   where horsegpt.horse_switch('horse_sale_needs_parent') and not exists (select 1 from parents b where b.id = p_buyer);
$$;

-- What a parent answered. It is kept here and nowhere the buyer can read, so the buyer never learns who the parent is.
create table if not exists horsegpt_lockbox.sale_parent_answers (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references horsegpt.animal_transfers (id) on delete cascade,
  parent_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  said_yes boolean not null,
  note text check (note is null or char_length(note) <= 500),
  answered_at timestamptz not null default now(),
  unique (transfer_id, parent_link)
);
create index if not exists idx_sale_parent_answers_link on horsegpt_lockbox.sale_parent_answers (parent_link);
alter table horsegpt_lockbox.sale_parent_answers enable row level security;
alter table horsegpt_lockbox.sale_parent_answers force row level security;
revoke all on horsegpt_lockbox.sale_parent_answers from public, anon, authenticated;

-- Has a parent who is asked now said yes?
create or replace function horsegpt.sale_parent_yes(p_transfer uuid, p_seller uuid, p_buyer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt_lockbox.sale_parent_answers x join horsegpt_lockbox.links l on l.link_id = x.parent_link
                  where x.transfer_id = p_transfer and x.said_yes and l.user_id in (select horsegpt.sale_parents(p_seller, p_buyer)));
$$;

-- Who a change is written down under. Nobody, while a parent's answer is being carried out.
create or replace function horsegpt.acting_user()
returns uuid language sql stable security definer set search_path = '' as $$
  select case when coalesce(current_setting('horsegpt.no_name', true), 'off') <> 'on' then (select auth.uid()) end;
$$;

-- Carries out a parent's answer with nobody's name on it: the sale, the horse's history and the notices keep who acted, and the buyer reads those.
create or replace function horsegpt.sale_parent_said(p_transfer uuid, p_yes boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_said text;
begin
  perform set_config('horsegpt.no_name', 'on', true);
  if p_yes then v_said := horsegpt.sale_finish(p_transfer);
  else
    update horsegpt.animal_transfers set status = 'declined', decided_at = now() where id = p_transfer;
    v_said := 'declined';
  end if;
  perform set_config('horsegpt.no_name', 'off', true);
  return v_said;
end $$;

-- The names of the horses a parent is asked about now, also when the horse is private. Only the name.
create or replace function horsegpt.sale_horses_asked()
returns table (animal_id uuid, name text) language sql stable security definer set search_path = '' as $$
  select distinct a.id, a.name from horsegpt_lockbox.guardian_links g
    join horsegpt_lockbox.links l on l.link_id = g.minor_link
    join horsegpt.animal_transfers t on t.from_user = l.user_id and t.status = 'pending' and (t.kind = 'offer' or t.buyer_yes_at is not null)
    join horsegpt.animals a on a.id = t.animal_id and a.owner_id = t.from_user
   where g.guardian_link = horsegpt_lockbox.my_link() and (select auth.uid()) in (select horsegpt.sale_parents(t.from_user, t.to_user));
$$;

-- The functions below keep everything they did; the history and the notices ask acting_user() who acted, the sale ones also wait for the parent, and the appeal one reads its days from Admin.
CREATE OR REPLACE FUNCTION horsegpt.records_appeal_claim(p_fix uuid, p_reason text, p_link text DEFAULT NULL::text, p_evidence uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.data_fixes%rowtype; v_animal uuid; v_id uuid; v_days int := horsegpt.setting_int('claim_appeal_days', 10);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  v_animal := horsegpt.data_fix_animal(f.target_kind, f.target_id);
  if not (f.reporter = v_me or (v_animal is not null and horsegpt.can_manage_animal(v_animal))) then
    raise exception 'HG_NOT_ALLOWED: only the person who filed it or the horse''s manager can appeal' using errcode = '42501';
  end if;
  if f.status not in ('accepted', 'rejected', 'done') or f.reviewed_at is null then
    raise exception 'HG_NOT_DECIDED: appeal after the decision' using errcode = '22023';
  end if;
  if f.reviewed_at < now() - make_interval(days => v_days) then
    raise exception 'HG_TOO_LATE: appeals are open for % days after the decision', v_days using errcode = '22023';
  end if;
  if f.appeal_of is not null or exists (select 1 from horsegpt.data_fixes a where a.appeal_of = p_fix) then
    raise exception 'HG_ONE_APPEAL: this claim was already appealed' using errcode = '23505';
  end if;
  if exists (select 1 from horsegpt.record_reputation r where r.user_id = v_me and r.appeal_banned_until > now()) then
    raise exception 'HG_APPEAL_PAUSED: appeals are paused on your account for now' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'HG_REASON: say what was wrong with the decision' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_evidence, '{}')) e(id)
             where not exists (select 1 from horsegpt.uploads u where u.id = e.id and u.owner_id = v_me)) then
    raise exception 'HG_BAD_EVIDENCE: attach your own uploads' using errcode = '22023';
  end if;
  insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field, suggested_value, other_target_id, label,
                                   current_value, reason, link, evidence, appeal_of, trust_level)
  values (v_me, f.target_kind, f.target_id, f.kind, f.field, f.suggested_value, f.other_target_id, f.label, f.current_value,
          left(btrim(p_reason), 280), p_link, coalesce(p_evidence, '{}'), p_fix,
          case when cardinality(coalesce(p_evidence, '{}')) > 0 or p_link is not null then 4 else 5 end)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.signs_sale(p_animal uuid, p_seller uuid, p_buyer uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.sale_signers(p_animal, p_seller, p_buyer) s(signer) where s.signer = (select auth.uid()))
      or (select auth.uid()) in (select horsegpt.sale_parents(p_seller, p_buyer));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.sale_answers(p_transfer uuid)
 RETURNS TABLE(signer uuid, party_profile_id uuid, share_pct numeric, said_yes boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.share_signer(t.party_profile_id, t.party_user_id), t.party_profile_id, t.share_pct,
         horsegpt.share_signer(t.party_profile_id, t.party_user_id) = any (x.owners_yes || x.from_user)
  from horsegpt.animal_transfers x
  join horsegpt.animal_ties t on t.animal_id = x.animal_id and t.role = 'co_owner' and t.status = 'active' and t.party_name is null
  where horsegpt.sale_asks_co_owners() and x.id = p_transfer and (x.kind = 'offer' or x.buyer_yes_at is not null) and x.status = 'pending'
    and ((select auth.uid()) in (x.from_user, x.to_user) or horsegpt.can_manage_animal(x.animal_id)
         or horsegpt.signs_sale(x.animal_id, x.from_user, x.to_user) or horsegpt.is_admin())
  union all
  -- A parent's yes. Who the parent is shows only to the parents, the seller and staff; everyone else sees the seller's side still waiting.
  select distinct case when k.knows then g.parent else x.from_user end, null::uuid, null::numeric, horsegpt.sale_parent_yes(x.id, x.from_user, x.to_user)
  from horsegpt.animal_transfers x
  cross join lateral (select p.parent, array_agg(p.parent) over () as everyone from horsegpt.sale_parents(x.from_user, x.to_user) p(parent)) g
  cross join lateral (select (select auth.uid()) = x.from_user or (select auth.uid()) = any (g.everyone) or horsegpt.is_admin() as knows) k
  where x.id = p_transfer and (x.kind = 'offer' or x.buyer_yes_at is not null) and x.status = 'pending'
    and ((select auth.uid()) in (x.from_user, x.to_user) or horsegpt.can_manage_animal(x.animal_id)
         or horsegpt.signs_sale(x.animal_id, x.from_user, x.to_user) or horsegpt.is_admin());
$function$;

CREATE OR REPLACE FUNCTION horsegpt.sale_finish(p_transfer uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t horsegpt.animal_transfers%rowtype; v_day date;
begin
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if t.status <> 'pending' then return t.status; end if;
  if (select a.owner_id from horsegpt.animals a where a.id = t.animal_id) is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    return 'cancelled';
  end if;
  -- A buyer whose account was closed since their yes can't take the horse, so this sale is over.
  if t.buyer_yes_at is not null and not coalesce(horsegpt.account_active(t.to_user), false) then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    perform horsegpt.notify(t.from_user, 'horses', 'sale_off', 'A sale you sent is off: the buyer''s account is closed', null, '/needs-you', horsegpt.acting_user(), 'animal', t.animal_id);
    return 'cancelled';
  end if;
  if t.buyer_yes_at is null
     or exists (select 1 from horsegpt.sale_signers(t.animal_id, t.from_user, t.to_user) s(signer) where s.signer <> all (t.owners_yes))
     or (exists (select 1 from horsegpt.sale_parents(t.from_user, t.to_user)) and not horsegpt.sale_parent_yes(t.id, t.from_user, t.to_user)) then
    return 'waiting';
  end if;
  v_day := coalesce(t.sale_date, current_date);
  update horsegpt.animal_transfers set status = 'accepted', decided_by = horsegpt.acting_user(), decided_at = now() where id = t.id;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, v_day), v_day)
   where animal_id = t.animal_id and role = 'co_owner' and status = 'active';
  perform horsegpt._animal_do_transfer(t.animal_id, t.to_user, v_day, 'transfer:' || t.id);
  return 'accepted';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_offer(p_animal uuid, p_to_user uuid DEFAULT NULL::uuid, p_sale_date date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
 RETURNS TABLE(transfer_id uuid, code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_code text;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
    raise exception 'HG_OWNER_ONLY: only the owner can hand over a horse' using errcode = '42501';
  end if;
  if p_to_user is not null and (p_to_user = v_me or not horsegpt.is_account(p_to_user)) then
    raise exception 'HG_NOT_FOUND: pick another member' using errcode = '22023';
  end if;
  insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, sale_date, note, created_by)
  values (p_animal, 'offer', v_me, p_to_user, p_sale_date, left(p_note, 1000), v_me)
  returning id into v_id;
  if p_to_user is null then
    v_code := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_');
    insert into horsegpt_lockbox.transfer_codes (transfer_id, code_hash)
    values (v_id, encode(extensions.digest(v_code, 'sha256'), 'hex'));
  end if;
  perform horsegpt.notify(s.signer, 'horses', 'sale_to_sign', 'A horse you own part of is being sold. It needs your answer', null, '/needs-you', v_me, 'animal', p_animal)
  from horsegpt.sale_signers(p_animal, v_me, p_to_user) s(signer);
  perform horsegpt.notify(p.parent, 'horses', 'sale_to_sign', 'A horse your teen owns is being sold. It needs your answer', null, '/needs-you', v_me, 'animal', p_animal)
  from horsegpt.sale_parents(v_me, p_to_user) p(parent);
  return query select v_id, v_code;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_respond(p_transfer uuid, p_accept boolean, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if not found or t.status <> 'pending' then raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = t.animal_id;
  if (t.kind = 'offer' or t.buyer_yes_at is not null) and v_owner = t.from_user and t.to_user is distinct from v_me
     and horsegpt.signs_sale(t.animal_id, t.from_user, t.to_user) then
    if v_me in (select horsegpt.sale_parents(t.from_user, t.to_user)) then
      insert into horsegpt_lockbox.sale_parent_answers as x (transfer_id, parent_link, said_yes, note) values (t.id, horsegpt_lockbox.my_link(), coalesce(p_accept, false), left(p_note, 500))
      on conflict (transfer_id, parent_link) do update set said_yes = excluded.said_yes, note = excluded.note, answered_at = now();
      if not exists (select 1 from horsegpt.sale_signers(t.animal_id, t.from_user, t.to_user) s(signer) where s.signer = v_me) then
        return horsegpt.sale_parent_said(t.id, coalesce(p_accept, false));
      end if;
    end if;
    if not coalesce(p_accept, false) then
      update horsegpt.animal_transfers set status = 'declined', decided_by = v_me, decided_at = now(), decision_note = left(p_note, 500) where id = t.id;
      return 'declined';
    end if;
    update horsegpt.animal_transfers set owners_yes = array(select distinct unnest(owners_yes || v_me)) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  if (t.kind = 'offer' and t.to_user is distinct from v_me) or (t.kind = 'claim' and v_owner is distinct from v_me) then
    raise exception 'HG_NOT_ALLOWED: this request is not yours to answer' using errcode = '42501';
  end if;
  if t.kind = 'offer' and v_owner is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    raise exception 'HG_STALE: the horse changed hands since this offer' using errcode = '22023';
  end if;
  if t.kind = 'offer' and p_accept then
    update horsegpt.animal_transfers set buyer_yes_at = now(), decision_note = left(p_note, 500) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  if p_accept then
    -- The owner says a claim is right. That hands the horse over like a sale does, so the co-owners are asked as well.
    if t.buyer_yes_at is null then
      perform horsegpt.notify(s.signer, 'horses', 'sale_to_sign', 'A horse you own part of is being handed over. It needs your answer', null, '/needs-you', v_me, 'animal', t.animal_id)
      from horsegpt.sale_signers(t.animal_id, v_me, t.to_user) s(signer);
      perform horsegpt.notify(p.parent, 'horses', 'sale_to_sign', 'A horse your teen owns is being handed over. It needs your answer', null, '/needs-you', v_me, 'animal', t.animal_id)
      from horsegpt.sale_parents(v_me, t.to_user) p(parent);
    end if;
    update horsegpt.animal_transfers set from_user = v_me, buyer_yes_at = coalesce(buyer_yes_at, now()), decision_note = left(p_note, 500) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  update horsegpt.animal_transfers set status = 'declined', decided_by = v_me, decided_at = now(), decision_note = left(p_note, 500) where id = t.id;
  return 'declined';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_papers', coalesce((select jsonb_agg(to_jsonb(x) - 'for_owner') from horsegpt.horse_papers x where (x.created_by = v_me or (x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'dna_requests', coalesce((select jsonb_agg(to_jsonb(x) - 'for_owner') from horsegpt.stablebook_dna_orders x where (x.owner_id = v_me or (x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'answers_on_my_teens_sales', coalesce((select jsonb_agg(to_jsonb(x) - 'parent_link') from horsegpt_lockbox.sale_parent_answers x where x.parent_link = v_link), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'));
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animals_log_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); k text;
  v_src text := coalesce(nullif(current_setting('horsegpt.change_source', true), ''), 'user');
  v_ref text := nullif(current_setting('horsegpt.change_ref', true), '');
begin
  if v_src not in ('user', 'registry', 'upload', 'web', 'producer', 'admin', 'transfer') then v_src := 'user'; end if;
  foreach k in array array['name', 'barn_name', 'species', 'breed', 'sex', 'color', 'foal_year', 'foaled_on', 'sire', 'dam',
    'markings', 'registry_ref', 'lives_at_text', 'lives_at_profile_id', 'jobs', 'sale_status', 'visibility', 'owner_id',
    'unnamed', 'farm_id', 'photo_path', 'hidden_at'] loop
    if o -> k is distinct from n -> k then
      insert into horsegpt.horse_revisions (animal_id, field, old_value, new_value, source, source_ref, changed_by)
      values (new.id, k, o ->> k, n ->> k, v_src, v_ref, horsegpt.acting_user());
    end if;
  end loop;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.people_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_action text; v_old jsonb; v_new jsonb;
begin
  v_new := to_jsonb(new);
  if tg_op = 'UPDATE' then v_old := to_jsonb(old); end if;
  if tg_table_name = 'animal_ties' then
    v_action := case when tg_op = 'INSERT' then 'tie_added'
                     when new.status is distinct from old.status then 'tie_' || new.status
                     when new.share_pct is distinct from old.share_pct or new.joint_no_split is distinct from old.joint_no_split then 'share_changed'
                     when new.is_primary is distinct from old.is_primary then 'primary_changed'
                     when new.party_user_id is distinct from old.party_user_id then 'tie_claimed'
                     else 'tie_changed' end;
    v_new := v_new - 'created_by'; v_old := v_old - 'created_by';
  elsif tg_table_name = 'ownership_changes' then
    v_action := case when tg_op = 'INSERT' then 'ownership_proposed' else 'ownership_' || new.status end;
  elsif tg_table_name = 'animal_leases' then
    v_action := case when tg_op = 'INSERT' then 'lease_offered' else 'lease_' || new.status end;
  elsif tg_table_name = 'animal_liens' then
    v_action := case when tg_op = 'INSERT' then 'lien_added' when new.released_on is not null and old.released_on is null then 'lien_released' else 'lien_changed' end;
  elsif tg_table_name = 'animal_disputes' then
    v_action := case when tg_op = 'INSERT' then 'dispute_opened' else 'dispute_' || new.status end;
  end if;
  if tg_op = 'UPDATE' and v_old = v_new then return null; end if;
  insert into horsegpt.people_history (animal_id, actor, action, ref_id, before, after)
  values (new.animal_id, horsegpt.acting_user(), v_action, new.id, v_old, v_new);
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.tell_transfer_waiting()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_horse text; v_owner uuid; v_who text;
begin
  if new.created_by is null then return null; end if;
  select a.name, a.owner_id into v_horse, v_owner from horsegpt.animals a where a.id = new.animal_id;
  if new.status = 'pending' then
    v_who := coalesce(horsegpt.display_name(new.created_by), 'A member');
    if new.kind = 'offer' then
      perform horsegpt.notify(new.to_user, 'horses', 'transfer_offer', v_who || ' is handing ' || v_horse || ' over to you', 'It waits for your yes.', '/needs-you',
                              new.created_by, 'animal', new.animal_id);
    else
      perform horsegpt.notify(v_owner, 'horses', 'transfer_claim', v_who || ' says ' || v_horse || ' is their horse', 'Say yes only if it is.', '/needs-you',
                              new.created_by, 'animal', new.animal_id);
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('accepted', 'declined') then
    perform horsegpt.notify(new.created_by, 'horses', 'transfer_answer', case when new.status = 'accepted' then 'Accepted: ' else 'Declined: ' end || 'the hand-over of ' || v_horse,
                            null, '/horses/a-' || new.animal_id || '?tab=people', horsegpt.acting_user(), 'animal', new.animal_id);
  end if;
  return null;
end $function$;

revoke all on function horsegpt.horse_card_pedigree(text), horsegpt.sale_parents(uuid, uuid), horsegpt.sale_parent_yes(uuid, uuid, uuid), horsegpt.sale_parent_said(uuid, boolean), horsegpt.acting_user(), horsegpt.sale_horses_asked() from public, anon, authenticated;
grant execute on function horsegpt.horse_card_pedigree(text) to service_role;
grant execute on function horsegpt.sale_horses_asked() to authenticated;
