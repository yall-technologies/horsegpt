-- One scam check for ads, private messages and pages (launch checks 127 and 136).
-- 1) Members can report an ad; until now only pages, horses, members, posts and messages could be reported.
-- 2) Every live ad is read against a list of warning signs that staff edit; a match goes to the staff reports list. Nothing is taken down by itself.
-- 3) The person who GETS a private message sees a warning next to it. Staff never see a private message unless someone in the chat reports it.
-- 4) A page that takes the same name as a verified page goes to staff.
-- 5) An ad that staff hide stays down until staff show it again.
-- Adds three Admin settings, one table, four columns and new functions; replaces three staff functions that change only where a line about ads says so.
-- report_item is left alone: ads have their own report_ad. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261226110000_horsegpt_scam_check.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('scam_copied_ad_letters', '80'::jsonb, false, false, 'An ad with the same words as another member''s live ad goes to staff only when it is at least this long. Short ads often match by chance.', 'integer', 20, 2000, null, false, 'Copied ad: shortest ad checked', 'Reports', 'letters'),
  ('scam_copied_name_letters', '5'::jsonb, false, false, 'A page with the same name as a verified page goes to staff only when the name is at least this long. Short names often match by chance.', 'integer', 2, 40, null, false, 'Copied name: shortest name checked', 'Reports', 'letters'),
  ('scam_chat_messages', '50'::jsonb, false, false, 'How many of the newest messages in a chat are read for warning signs when a member opens it.', 'integer', 1, 500, null, false, 'Chat warnings: newest messages checked', 'Reports', 'messages'),
  ('reports_list_rows', '500'::jsonb, false, false, 'The most reports the staff list shows at once. Open ones about a minor or an animal come first.', 'integer', 50, 2000, null, false, 'Reports list: most rows', 'Reports', 'rows'),
  ('member_reports_rows', '50'::jsonb, false, false, 'The most reports shown on a member''s Admin page, about them and by them.', 'integer', 10, 500, null, false, 'Member page: most reports', 'Reports', 'rows')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('scam_copied_ad_letters', 'scam_copied_name_letters', 'scam_chat_messages', 'reports_list_rows', 'member_reports_rows')
on conflict (key) do nothing;

create table if not exists horsegpt.scam_signs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('words', 'link', 'built_in')),
  sign text not null check (char_length(btrim(sign)) between 3 and 80),
  why text not null check (char_length(btrim(why)) between 5 and 200),
  is_on boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (kind, sign)
);
comment on table horsegpt.scam_signs is 'Words, links and built-in signs that make an ad or a message look like a scam. Staff edit it on the Reports screen.';
alter table horsegpt.scam_signs enable row level security;
alter table horsegpt.scam_signs force row level security;
create policy scam_signs_admin on horsegpt.scam_signs for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.scam_signs from public, anon, authenticated;
grant select on horsegpt.scam_signs to authenticated;
-- Crypto alone is not a sign: horses have that name, and a cryptorchid is a kind of stallion.
insert into horsegpt.scam_signs (kind, sign, why) values
  ('words', 'gift card', 'Asks for gift cards. No real seller or buyer is paid that way.'),
  ('words', 'western union', 'Asks for money by Western Union. Money sent that way can''t be called back.'),
  ('words', 'moneygram', 'Asks for money by MoneyGram. Money sent that way can''t be called back.'),
  ('words', 'wire the money', 'Asks for a wire. A wire can''t be called back.'),
  ('words', 'wire transfer', 'Asks for a wire. A wire can''t be called back.'),
  ('words', 'bitcoin', 'Asks for bitcoin. It can''t be called back.'),
  ('words', 'pay in crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'pay with crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'paid in crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'paid with crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'payment in crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'deposit in crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'accept crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'accepts crypto', 'Asks for crypto. It can''t be called back.'),
  ('words', 'crypto wallet', 'Asks for crypto. It can''t be called back.'),
  ('words', 'crypto payment', 'Asks for crypto. It can''t be called back.'),
  ('words', 'cryptocurrency', 'Asks for crypto. It can''t be called back.'),
  ('words', 'usdt', 'Asks for crypto. It can''t be called back.'),
  ('words', 'friends and family', 'Asks for a friends and family payment. Those have no buyer protection.'),
  ('words', 'cashier''s check', 'Talks about a cashier''s check. Fake ones are common; ask the bank named on it before you hand anything over.'),
  ('words', 'certified check', 'Talks about a certified check. Fake ones are common; ask the bank named on it before you hand anything over.'),
  ('words', 'send back the difference', 'Asks you to send money back. That is how a fake check takes your money.'),
  ('words', 'refund the difference', 'Asks you to send money back. That is how a fake check takes your money.'),
  ('words', 'pay my shipper', 'Wants the hauler paid through you. That is how a fake check takes your money.'),
  ('words', 'deposit to hold', 'Asks for a deposit to hold it. See the horse or item first.'),
  ('words', 'sight unseen', 'Wants to deal without seeing the horse or item.'),
  ('words', 'verification code', 'Talks about a verification code. Never give anyone a code that was sent to you.'),
  ('link', 'bit.ly', 'Has a shortened link, so you can''t see where it goes.'),
  ('link', 'tinyurl.com', 'Has a shortened link, so you can''t see where it goes.'),
  ('link', 'cutt.ly', 'Has a shortened link, so you can''t see where it goes.'),
  ('link', 'is.gd', 'Has a shortened link, so you can''t see where it goes.'),
  ('link', 'rb.gy', 'Has a shortened link, so you can''t see where it goes.'),
  ('link', 'shorturl.at', 'Has a shortened link, so you can''t see where it goes.'),
  ('built_in', 'lookalike link', 'Has a link made to look like HorseGPT, but it isn''t ours.'),
  ('built_in', 'hidden link', 'Has a link that hides where it goes.'),
  ('built_in', 'copied ad', 'Uses the same words as another member''s live ad.'),
  ('built_in', 'copied name', 'Has the same name as a verified page that belongs to someone else.')
on conflict (kind, sign) do nothing;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('scam_signs', 'id', '{id}', 'document_artifact', 'scam_sign', null, 'sign', null, 'belongs_to', true, true, 'One warning sign the scam check looks for, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger scam_signs_node after delete on horsegpt.scam_signs for each row execute function core.sync_node_trigger();

alter table horsegpt.listings add column if not exists hidden_at timestamptz, add column if not exists hidden_by uuid;
create index if not exists listings_hidden_by_idx on horsegpt.listings (hidden_by) where hidden_by is not null;
create index if not exists listings_live_words_idx on horsegpt.listings (md5(lower(btrim(description)))) where status = 'active';
alter table horsegpt.reports add column if not exists found_by_check boolean not null default false;
-- The list of kinds on reports can't grow, so an ad is saved as a post with the exact word beside it. Read it with coalesce(exact_kind, target_kind).
alter table horsegpt.reports add column if not exists exact_kind text check (exact_kind in ('listing'));
comment on column horsegpt.reports.exact_kind is 'What was reported when target_kind has no word for it: listing is an ad. Empty for everything else.';

create or replace function horsegpt.scam_sign_why(p_sign text) returns text language sql stable security definer set search_path = '' as $$
  select s.why from horsegpt.scam_signs s where s.kind = 'built_in' and s.sign = p_sign and s.is_on;
$$;

-- Why a text looks like a scam; empty when it doesn't. "No wire transfers" and "we don't take gift cards" are a seller being careful, so a sign that is itself
-- turned down doesn't count. Only small words may stand between the "no" and the sign: "I do not have paypal so pay by gift card" still counts.
-- "Without" is not a no: "I can't ship without a wire transfer" asks for one.
create or replace function horsegpt.scam_reasons(p_text text) returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  v text := regexp_replace(lower(translate(coalesce(p_text, ''), '‘’', '''''')), '\s+', ' ', 'g');
  v_signs text;
  v_said text := v;
  v_hosts text[];
  v_out text[];
begin
  select coalesce(array_agg(distinct m[1]), '{}') into v_hosts from regexp_matches(v, '(?:^|[^a-z0-9@.-])(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,24})(?![a-z0-9@-])', 'g') m;
  select string_agg(regexp_replace(lower(btrim(s.sign)), '([][(){}.*+?^$|\\])', '\\\1', 'g'), '|' order by char_length(s.sign) desc) into v_signs
    from horsegpt.scam_signs s where s.is_on and s.kind = 'words';
  if v_signs is not null then
    v_said := regexp_replace(v, '(?<!\mwhy )(?<!\mif )\m(?:no|not|never|don''?t|won''?t|doesn''?t|can''?t|cannot)'
      || '(?: (?:accept|accepting|take|taking|use|using|do|doing|want|wanting|need|ask|asking|for|pay|paying|paid|payments?|send|sending|by|with|via|in|through|to|any|a|an|the|your|my|me|be|ever))*'
      || ' (?:' || v_signs || ')[a-z]*'
      || '(?:(?:, ?(?:' || v_signs || '|crypto|checks?|paypal|venmo|zelle)[a-z]*)*,? (?:or|nor) (?:any |a )?(?:' || v_signs || '|crypto|checks?|paypal|venmo|zelle)[a-z]*)?', ' ', 'g');
  end if;
  select array_agg(distinct s.why) into v_out from horsegpt.scam_signs s
   where s.is_on and (
        (s.kind = 'words' and position(lower(btrim(s.sign)) in v_said) > 0)
     or (s.kind = 'link' and exists (select 1 from unnest(v_hosts) h where h = lower(s.sign) or h like '%.' || lower(s.sign)))
     or (s.kind = 'built_in' and s.sign = 'lookalike link' and exists (select 1 from unnest(v_hosts) h
          where h ~ 'h[o0]rse-?gp[t7]' and h <> 'horsegpt.com' and h not like '%.horsegpt.com'))
     or (s.kind = 'built_in' and s.sign = 'hidden link' and v ~ 'https?://([0-9]{1,3}(\.[0-9]{1,3}){3}|[^ /?#]*@|[^ /?#]*xn--|[^ /?#]*[^ -~])'));
  return coalesce(v_out, '{}');
end $$;

-- Two names that read the same: capitals, spaces, dots and swapped letters such as 0 for o don't make a different name.
create or replace function horsegpt.name_as_read(p_name text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(coalesce(p_name, '')), '015$l', 'oissi'), '[^a-z]', '', 'g');
$$;
create index if not exists profiles_verified_name_idx on horsegpt.profiles (horsegpt.name_as_read(name)) where verified_at is not null;
create or replace function horsegpt.copies_verified_name(p_name text, p_owner uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select char_length(horsegpt.name_as_read(p_name)) >= horsegpt.setting_int('scam_copied_name_letters') and exists (select 1 from horsegpt.profiles p
    where p.verified_at is not null and p.owner_id is distinct from p_owner and horsegpt.name_as_read(p.name) = horsegpt.name_as_read(p_name))
    and not exists (select 1 from horsegpt.profiles p where p.verified_at is not null and p.owner_id = p_owner and horsegpt.name_as_read(p.name) = horsegpt.name_as_read(p_name));
$$;

-- Puts one thing on the staff reports list. The same finding is never listed twice, also not after staff left it up.
create or replace function horsegpt.scam_flag(p_kind text, p_id uuid, p_owner uuid, p_reason text, p_why text[]) returns void language plpgsql security definer set search_path = '' as $$
declare v_note text := left(array_to_string(p_why, chr(10)), 1000);
begin
  if coalesce(cardinality(p_why), 0) = 0 or exists (select 1 from horsegpt.reports r where coalesce(r.exact_kind, r.target_kind) = p_kind and r.target_id = p_id and r.found_by_check and r.note = v_note) then return; end if;
  update horsegpt.reports set note = v_note where coalesce(exact_kind, target_kind) = p_kind and target_id = p_id and found_by_check and status = 'open';
  if not found then
    insert into horsegpt.reports (reporter, target_kind, exact_kind, target_id, target_owner, reason, note, found_by_check)
    values (null, case p_kind when 'listing' then 'post' else p_kind end, case p_kind when 'listing' then 'listing' end, p_id, p_owner, p_reason, v_note, true);
  end if;
end $$;

create or replace function horsegpt.scam_look_at_ad() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_why text[];
begin
  if new.status <> 'active' then return null; end if;
  v_why := horsegpt.scam_reasons(concat_ws(chr(10), new.title, new.description, new.video_url));
  if char_length(btrim(coalesce(new.description, ''))) >= horsegpt.setting_int('scam_copied_ad_letters') and exists (select 1 from horsegpt.listings l
       where l.status = 'active' and l.seller_id <> new.seller_id and l.expires_at > now() and md5(lower(btrim(l.description))) = md5(lower(btrim(new.description)))
         and (new.profile_id is null or l.profile_id is distinct from new.profile_id)) then
    v_why := array_remove(v_why || horsegpt.scam_sign_why('copied ad'), null);
  end if;
  perform horsegpt.scam_flag('listing', new.id, new.seller_id, 'spam', v_why);
  return null;
end $$;
create trigger zz_scam_look after insert or update of status, title, description, video_url on horsegpt.listings for each row execute function horsegpt.scam_look_at_ad();

create or replace function horsegpt.scam_look_at_page() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_minor and new.verified_at is null and horsegpt.copies_verified_name(new.name, new.owner_id) then
    perform horsegpt.scam_flag('profile', new.id, new.owner_id, 'fake', array_remove(array[horsegpt.scam_sign_why('copied name')], null));
  end if;
  return null;
end $$;
create trigger zz_scam_look after insert or update of name on horsegpt.profiles for each row execute function horsegpt.scam_look_at_page();

-- An ad staff hid can't be put back by its seller.
create or replace function horsegpt.guard_hidden_ad() returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.hidden_at is not null)
     or (tg_op = 'UPDATE' and (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
         and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on') then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  if new.hidden_at is not null and new.status in ('active', 'pending') then
    raise exception 'HG_AD_HIDDEN: HorseGPT staff took this ad down, so it can''t go back up' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger zz_guard_hidden_ad before insert or update on horsegpt.listings for each row execute function horsegpt.guard_hidden_ad();

-- The warnings for messages I got in one chat, newest first, as many as the Admin setting says. A row without a message is about the other person's name.
create or replace function horsegpt.chat_warnings(p_chat uuid) returns table (message_id uuid, why text[]) language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_other uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_chat and m.link_id = v_link) then
    v_other := horsegpt.dm_other(p_chat);
    if horsegpt.blocked_by_me(v_other) then return; end if;
    return query select q.id, q.found from (select d.id, horsegpt.scam_reasons(d.body) found from horsegpt_lockbox.dm_messages d
      where d.thread_id = p_chat and d.sender_link <> v_link and d.hidden_at is null order by d.created_at desc limit horsegpt.setting_int('scam_chat_messages')) q where cardinality(q.found) > 0;
  else
    select case when b.member_a = v_me then b.member_b else b.member_a end into v_other from horsegpt.barnline_threads b where b.id = p_chat and v_me in (b.member_a, b.member_b);
    if v_other is null then return; end if;
    return query select q.id, q.found from (select b.id, horsegpt.scam_reasons(b.body) found from horsegpt.barnline_messages b
      where b.thread_id = p_chat and b.sender_id <> v_me order by b.created_at desc limit horsegpt.setting_int('scam_chat_messages')) q where cardinality(q.found) > 0;
  end if;
  return query select null::uuid, array[w.why] from horsegpt.accounts a, lateral (select horsegpt.scam_sign_why('copied name') why) w
    where a.user_id = v_other and w.why is not null and horsegpt.copies_verified_name(a.first_name || ' ' || a.last_name, v_other);
end $$;

create or replace function horsegpt.admin_scam_sign_save(p_kind text, p_sign text, p_why text, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_sign text := lower(btrim(p_sign)); v_old jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change warning signs' using errcode = '42501'; end if;
  if p_kind not in ('words', 'link') or (p_kind = 'link' and v_sign !~ '^([a-z0-9-]+\.)+[a-z]{2,24}$') then raise exception 'HG_BAD_SIGN: words, or a web address such as example.com' using errcode = '22023'; end if;
  select to_jsonb(s) into v_old from horsegpt.scam_signs s where s.kind = p_kind and s.sign = v_sign;
  insert into horsegpt.scam_signs (kind, sign, why) values (p_kind, v_sign, btrim(p_why))
  on conflict (kind, sign) do update set why = excluded.why, is_on = true, updated_at = now() returning id into v_id;
  perform horsegpt.audit_write('scam_sign.save', 'scam_sign', v_sign, v_old, jsonb_build_object('kind', p_kind, 'why', btrim(p_why)), p_reason);
  return v_id;
end $$;
create or replace function horsegpt.admin_scam_sign_set(p_id uuid, p_on boolean, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare v_sign text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change warning signs' using errcode = '42501'; end if;
  update horsegpt.scam_signs set is_on = coalesce(p_on, false), updated_at = now() where id = p_id returning sign into v_sign;
  if v_sign is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform horsegpt.audit_write('scam_sign.' || case when p_on then 'on' else 'off' end, 'scam_sign', v_sign, null, jsonb_build_object('is_on', p_on), p_reason);
end $$;

revoke all on function horsegpt.scam_sign_why(text), horsegpt.scam_reasons(text), horsegpt.copies_verified_name(text, uuid), horsegpt.scam_flag(text, uuid, uuid, text, text[]),
  horsegpt.scam_look_at_ad(), horsegpt.scam_look_at_page(), horsegpt.guard_hidden_ad(), horsegpt.chat_warnings(uuid),
  horsegpt.admin_scam_sign_save(text, text, text, text), horsegpt.admin_scam_sign_set(uuid, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.chat_warnings(uuid), horsegpt.admin_scam_sign_save(text, text, text, text), horsegpt.admin_scam_sign_set(uuid, boolean, text) to authenticated;

-- Report an ad: the same daily limit, reasons and one-open-report rule as report_item.
create or replace function horsegpt.report_ad(p_id uuid, p_reason text, p_note text default null) returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.reports x
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('reports_per_day', 10) then
    raise exception 'HG_REPORT_LIMIT: % reports a day; try again tomorrow', horsegpt.setting_int('reports_per_day', 10) using errcode = '54000';
  end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then
    raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023';
  end if;
  select l.seller_id into v_owner from horsegpt.listings l where l.id = p_id and horsegpt.can_view_listing(l.id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_ITEM: you cannot report your own ad' using errcode = '22023'; end if;
  insert into horsegpt.reports (reporter, target_kind, exact_kind, target_id, target_owner, reason, note)
  values (v_me, 'post', 'listing', p_id, v_owner, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (reporter, target_kind, target_id) where status = 'open' do nothing
  returning id into v_report;
  if v_report is not null and p_reason in ('minor', 'animal_welfare') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'urgent_report',
        case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/admin/reports', null, 'report', v_report);
    end loop;
  end if;
  return 'ok';
end $$;
revoke all on function horsegpt.report_ad(uuid, text, text) from public, anon;
grant execute on function horsegpt.report_ad(uuid, text, text) to authenticated;

-- The three staff functions below are the live ones with lines for ads added (search for 'listing', exact_kind and found_by_check).
CREATE OR REPLACE FUNCTION "horsegpt"."admin_reports"("p_status" "text" DEFAULT 'open'::"text") RETURNS TABLE("id" "uuid", "target_kind" "text", "target_id" "uuid", "target_label" "text", "target_href" "text", "target_hidden" boolean, "reason" "text", "note" "text", "reporter_name" "text", "owner_name" "text", "status" "text", "created_at" timestamp with time zone, "resolved_at" timestamp with time zone, "same_target_open" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.target_kind, r.target_id,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select left(coalesce(po.body, '[photo or share]'), 80) from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select left(pc.body, 80) from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select 'Message: ' || left(coalesce(d.body, '[attachment]'), 60) from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select 'Group: ' || g.name from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select 'Group post: ' || left(coalesce(gp.body, '[ride card]'), 60) from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select 'Group chat: ' || left(gm.body, 60) from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select 'Meet card: ' || left(coalesce(mp.about, '(no about text)'), 60) from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select 'Announcement: ' || ba.title from horsegpt.barn_announcements ba where ba.id = r.target_id)
             when 'listing' then (select 'Ad: ' || li.title from horsegpt.listings li where li.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           case r.target_kind
             when 'profile' then (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select '/profiles/' || p.slug from horsegpt.animals an
                                 join horsegpt.profiles p on p.id = an.farm_id where an.id = r.target_id)
             when 'post' then '/posts/' || r.target_id
             when 'comment' then (select '/posts/' || pc.post_id from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then '/admin/reports/' || r.id
             when 'group' then (select '/groups/' || g.slug from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select '/groups/' || g.slug from horsegpt.group_posts gp join horsegpt.groups g on g.id = gp.group_id where gp.id = r.target_id)
             when 'group_message' then '/admin/reports/' || r.id
             when 'meet_profile' then '/admin/reports/' || r.id
             when 'barn_announcement' then '/admin/reports/' || r.id
             when 'listing' then '/market/' || r.target_id
             else (select '/members/' || ta.member_no from horsegpt.accounts ta where ta.user_id = r.target_id) end,
           case r.target_kind
             when 'profile' then (select p.hidden_at is not null from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.hidden_at is not null from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select po.hidden_at is not null from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select pc.hidden_at is not null from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select d.hidden_at is not null from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select g.hidden_at is not null from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select gp.hidden_at is not null from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select gm.hidden_at is not null from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select mp.hidden_at is not null from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select ba.hidden_at is not null from horsegpt.barn_announcements ba where ba.id = r.target_id)
             when 'listing' then (select li.hidden_at is not null from horsegpt.listings li where li.id = r.target_id)
             else false end,
           r.reason, r.note,
           case when r.found_by_check then 'Automatic check' else coalesce((select ra.first_name || ' ' || ra.last_name from horsegpt.accounts ra where ra.user_id = r.reporter), 'UNKNOWN') end,
           coalesce((select oa.first_name || ' ' || oa.last_name from horsegpt.accounts oa where oa.user_id = r.target_owner), 'UNKNOWN'),
           r.status, r.created_at, r.resolved_at,
           (select count(*)::int from horsegpt.reports r2
             where coalesce(r2.exact_kind, r2.target_kind) = r.target_kind and r2.target_id = r.target_id and r2.status = 'open')
    from (select x.id, coalesce(x.exact_kind, x.target_kind) as target_kind, x.target_id, x.target_owner, x.reporter, x.reason, x.note, x.status, x.created_at, x.resolved_at, x.found_by_check
            from horsegpt.reports x) r
    where r.status = coalesce(p_status, r.status)
    order by (r.status = 'open' and r.reason in ('minor', 'animal_welfare')) desc, r.created_at desc limit horsegpt.setting_int('reports_list_rows');
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."admin_resolve_report"("p_report" "uuid", "p_action" "text", "p_note" "text" DEFAULT NULL::"text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); r horsegpt.reports%rowtype; v_n int;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can act on reports' using errcode = '42501';
  end if;
  if p_action not in ('hide', 'no_action') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into r from horsegpt.reports where id = p_report for update;
  if not found or r.status <> 'open' then
    raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023';
  end if;
  r.target_kind := coalesce(r.exact_kind, r.target_kind);
  if p_action = 'hide' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    if r.target_kind = 'profile' then
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'animal' then
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'post' then
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'comment' then
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'message' then
      update horsegpt_lockbox.dm_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group' then
      update horsegpt.groups set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_post' then
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_message' then
      update horsegpt_lockbox.group_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'meet_profile' then
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'barn_announcement' then
      update horsegpt.barn_announcements set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'listing' then
      update horsegpt.listings set hidden_at = now(), hidden_by = v_me, status = case when status in ('active', 'pending') then 'withdrawn' else status end
       where id = r.target_id and hidden_at is null;
    else
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    end if;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  with closed as (
    update horsegpt.reports
       set status = case when p_action = 'hide' then 'hidden' else 'no_action' end, resolved_at = now(), resolved_by = v_me
     where coalesce(exact_kind, target_kind) = r.target_kind and target_id = r.target_id and status = 'open'
     returning id)
  insert into horsegpt.report_actions (report_id, action, note, acted_by)
  select c.id, p_action, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_me from closed c;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."admin_report_log"("p_limit" integer DEFAULT 100) RETURNS TABLE("acted_at" timestamp with time zone, "action" "text", "note" "text", "admin_name" "text", "target_kind" "text", "target_label" "text", "reason" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see the report log' using errcode = '42501';
  end if;
  return query
    select l.acted_at, l.action, l.note,
           coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = l.acted_by), 'UNKNOWN'),
           coalesce(r.exact_kind, r.target_kind),
           coalesce(case coalesce(r.exact_kind, r.target_kind)
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             when 'listing' then (select 'Ad: ' || li.title from horsegpt.listings li where li.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           r.reason
    from horsegpt.report_actions l join horsegpt.reports r on r.id = l.report_id
    order by l.acted_at desc limit greatest(1, least(coalesce(p_limit, 100), 1000));
end $$;
