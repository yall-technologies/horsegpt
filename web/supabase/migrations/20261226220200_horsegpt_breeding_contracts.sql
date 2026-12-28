-- Breeding contracts that both sides sign in the app, each stallion's own wording, and breeder's certificates. Additive.
-- Undo: web/supabase/undo/UNDO_20261226220200_horsegpt_breeding_contracts.sql
-- What was signed can't be changed: members read these tables, and only the functions below write them. A minor's side is signed by the linked parent.
create table if not exists horsegpt.breeding_contract_templates (
  id uuid primary key default gen_random_uuid(),
  stallion_animal_id uuid not null unique references horsegpt.animals (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 40 and 20000),
  saved_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_breeding_contract_templates_by on horsegpt.breeding_contract_templates (saved_by);

create table if not exists horsegpt.breeding_contracts (
  id uuid primary key default gen_random_uuid(),
  breeding_id uuid not null references horsegpt.breedings (id) on delete cascade,
  terms jsonb not null,
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  state text not null default 'sent' check (state in ('sent', 'signed', 'declined', 'void')),
  on_paper boolean not null default false,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now(),
  done_at timestamptz,
  done_note text check (char_length(done_note) <= 600)
);
create unique index if not exists breeding_contracts_one_live on horsegpt.breeding_contracts (breeding_id) where state in ('sent', 'signed');
create index if not exists idx_breeding_contracts_by on horsegpt.breeding_contracts (sent_by);

create table if not exists horsegpt.breeding_contract_signatures (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references horsegpt.breeding_contracts (id) on delete cascade,
  side text not null check (side in ('mare', 'stallion')),
  typed_name text not null check (char_length(btrim(typed_name)) between 3 and 120),
  signer uuid references auth.users (id) on delete set null,
  for_minor boolean not null default false,
  words_mark text not null, -- a fingerprint of the terms and wording at the moment of signing
  signed_at timestamptz not null default now(),
  unique (contract_id, side)
);
create index if not exists idx_breeding_contract_signatures_by on horsegpt.breeding_contract_signatures (signer);

create table if not exists horsegpt.breeding_certificates (
  id uuid primary key default gen_random_uuid(),
  breeding_id uuid not null unique references horsegpt.breedings (id) on delete cascade,
  facts jsonb not null,
  typed_name text not null check (char_length(btrim(typed_name)) between 3 and 120),
  signed_by uuid references auth.users (id) on delete set null,
  signed_at timestamptz not null default now()
);
create index if not exists idx_breeding_certificates_by on horsegpt.breeding_certificates (signed_by);

create or replace function horsegpt.breeding_words_mark(p_terms jsonb, p_body text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(coalesce(p_terms::text, '') || chr(10) || coalesce(p_body, ''), 'sha256'), 'hex');
$$;
-- Why I can't sign for the stallion's side, or null when I can: 'me' (I'm under 18), 'owner' (his owner is under 18 and I'm not their linked parent),
-- or, for a contract's words, 'no_parent' (the person who asked is under 18 with no linked parent to read and sign them).
create or replace function horsegpt.breeding_sign_block(p_breeding uuid, p_words boolean default false)
returns text language sql stable security definer set search_path = '' as $$
  select case when horsegpt.is_minor_account((select auth.uid())) then 'me'
              when k.side = 'stallion' and horsegpt.is_minor_account(s.owner_id) and not horsegpt.is_linked_parent((select auth.uid()), s.owner_id) then 'owner'
              when p_words and k.side = 'stallion' and horsegpt.is_minor_account(b.created_by) and not horsegpt.is_linked_parent(null, b.created_by) then 'no_parent' end
    from horsegpt.breedings b left join horsegpt.animals s on s.id = b.stallion_animal_id cross join lateral (select horsegpt.breeding_party(b.id) as side) k
   where b.id = p_breeding and k.side is not null;
$$;
create or replace function horsegpt.breeding_sign_check(p_breeding uuid, p_words boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_why text := horsegpt.breeding_sign_block(p_breeding, p_words);
begin
  if v_why = 'me' then raise exception 'HG_PARENT: a linked parent has to sign this' using errcode = '42501'; end if;
  if v_why = 'owner' then raise exception 'HG_PARENT: his owner is under 18, so only their linked parent signs' using errcode = '42501'; end if;
  if v_why = 'no_parent' then raise exception 'HG_YOUTH: they are under 18; their parent has to be linked before you send a contract' using errcode = '42501'; end if;
end $$;
-- The facts both papers start from, as they stand now. A horse's own record is read only when the reader may; otherwise the name that was typed.
create or replace function horsegpt.breeding_facts(p_breeding uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('season_year', b.season_year, 'method', b.method, 'bred_dates', b.bred_dates,
      'mare', coalesce(m.name, b.mare_name), 'mare_registry', n.mare, 'recipient', b.recipient_name,
      'stallion', coalesce(s.name, b.stallion_name), 'stallion_registry', n.stallion,
      'fee_cents', coalesce(b.fee_cents, y.fee_cents), 'booking_fee_cents', y.booking_fee_cents, 'chute_fee_cents', y.chute_fee_cents, 'live_foal', coalesce(y.live_foal, false),
      'foaled_on', b.foaled_on, 'foal', f.name, 'foal_sex', b.foal_sex, 'foal_color', b.foal_color)
    from horsegpt.breedings b
    left join horsegpt.breeding_reg_numbers(array[p_breeding]) n on n.id = b.id
    left join horsegpt.animals m on m.id = b.mare_animal_id and ((b.asked_at is not null and b.booking_state = 'accepted') or horsegpt.breeding_horse_ok(m.id) or horsegpt.horse_owner_or_parent(m.id))
    left join horsegpt.animals s on s.id = b.stallion_animal_id and ((b.asked_at is not null and b.booking_state = 'accepted') or horsegpt.breeding_horse_ok(s.id) or horsegpt.horse_owner_or_parent(s.id))
    left join horsegpt.animals f on f.id = b.foal_animal_id
    left join horsegpt.stallion_seasons y on y.animal_id = b.stallion_animal_id and y.season_year = b.season_year
   where b.id = p_breeding;
$$;

create or replace function horsegpt.breeding_contract_words(p_stallion uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not (horsegpt.stallion_side(p_stallion) or horsegpt.horse_owner_or_parent(p_stallion)) then raise exception 'HG_NOT_FOUND: that stallion is not yours' using errcode = '42501'; end if;
  return coalesce((select t.body from horsegpt.breeding_contract_templates t where t.stallion_animal_id = p_stallion),
                  (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'breeding_contract_starter'));
end $$;

-- Sends the contract with the sender's own signature on it. The booking has to be accepted first.
create or replace function horsegpt.breeding_contract_send(p_breeding uuid, p_body text, p_name text, p_keep boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.breedings; v_id uuid; v_facts jsonb; v_owner uuid;
begin
  select * into b from horsegpt.breedings x where x.id = p_breeding for update;
  if b.id is null or b.stallion_animal_id is null or horsegpt.breeding_party(p_breeding) is distinct from 'stallion' then raise exception 'HG_NOT_FOUND: that booking is not yours' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('breeding_contracts_on') then raise exception 'HG_OFF: contracts are switched off' using errcode = '22023'; end if;
  perform horsegpt.breeding_sign_check(p_breeding, true);
  if b.created_by = v_me then raise exception 'HG_OWN: this booking is your own, so there is no second side to sign it' using errcode = '22023'; end if;
  if coalesce(b.booking_state, '') <> 'accepted' or b.status = 'cancelled' then raise exception 'HG_NOT_BOOKED: accept the booking first' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.breeding_contracts c where c.breeding_id = p_breeding and c.state in ('sent', 'signed')) then raise exception 'HG_TWICE: this booking already has a contract' using errcode = '22023'; end if;
  v_facts := horsegpt.breeding_facts(p_breeding) - 'foal' - 'foaled_on' - 'foal_sex' - 'foal_color';
  insert into horsegpt.breeding_contracts (breeding_id, terms, body, sent_by) values (p_breeding, v_facts, btrim(p_body), v_me) returning id into v_id;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = b.stallion_animal_id;
  insert into horsegpt.breeding_contract_signatures (contract_id, side, typed_name, signer, for_minor, words_mark)
  values (v_id, 'stallion', btrim(p_name), v_me, horsegpt.is_minor_account(v_owner), horsegpt.breeding_words_mark(v_facts, btrim(p_body)));
  if p_keep then
    insert into horsegpt.breeding_contract_templates as t (stallion_animal_id, body, saved_by) values (b.stallion_animal_id, btrim(p_body), v_me)
    on conflict (stallion_animal_id) do update set body = excluded.body, saved_by = v_me, updated_at = now();
  end if;
  perform horsegpt.notify(b.created_by, 'messages', 'breeding_contract', 'A breeding contract is ready for ' || coalesce(b.mare_name, 'your mare'),
    case when horsegpt.is_minor_account(b.created_by) then 'A linked parent signs it.' end, '/breeding/' || p_breeding::text || '/contract', v_me, 'breeding', p_breeding);
  return v_id;
end $$;

create or replace function horsegpt.breeding_contract_sign(p_contract uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.breeding_contracts; b horsegpt.breedings;
begin
  select * into c from horsegpt.breeding_contracts x where x.id = p_contract for update;
  select * into b from horsegpt.breedings x where x.id = c.breeding_id;
  if b.id is null or horsegpt.breeding_party(b.id) is null then raise exception 'HG_NOT_FOUND: that contract is not yours' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_PARENT: a linked parent has to sign this' using errcode = '42501'; end if;
  -- The person who asked for the booking signs, or the parent linked to them. A helper on the mare can't sign for her owner.
  if v_me <> b.created_by and not horsegpt.is_linked_parent(v_me, b.created_by) then raise exception 'HG_NOT_SIGNER: only the person who asked for this booking signs' using errcode = '42501'; end if;
  if c.state <> 'sent' then raise exception 'HG_DONE: that contract is not waiting for a signature' using errcode = '22023'; end if;
  insert into horsegpt.breeding_contract_signatures (contract_id, side, typed_name, signer, for_minor, words_mark)
  values (c.id, 'mare', btrim(p_name), v_me, v_me <> b.created_by, horsegpt.breeding_words_mark(c.terms, c.body));
  update horsegpt.breeding_contracts set state = 'signed', done_at = now() where id = c.id;
  perform horsegpt.stallion_side_tell(b.stallion_animal_id, 'breeding_contract_signed', 'Contract signed: ' || coalesce(b.mare_name, 'a mare'), null, '/breeding/' || b.id::text || '/contract', b.id);
end $$;

-- Turned down by the mare's side before signing, or taken back by the stallion's side. A signed one is only voided when the booking is over.
create or replace function horsegpt.breeding_contract_close(p_contract uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.breeding_contracts; b horsegpt.breedings; v_side text;
begin
  select * into c from horsegpt.breeding_contracts x where x.id = p_contract for update;
  select * into b from horsegpt.breedings x where x.id = c.breeding_id;
  v_side := horsegpt.breeding_party(b.id);
  if b.id is null or v_side is null or (v_side = 'mare' and v_me <> b.created_by and not horsegpt.is_linked_parent(v_me, b.created_by)) then raise exception 'HG_NOT_FOUND: that contract is not yours' using errcode = '42501'; end if;
  if c.state not in ('sent', 'signed') then raise exception 'HG_DONE: that contract is already closed' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_note, '')), '') is not null and not horsegpt.breeding_note_ok(b.id) then raise exception 'HG_YOUTH: leave the note empty; a parent can write to them' using errcode = '22023'; end if;
  if c.state = 'signed' and b.status <> 'cancelled' then raise exception 'HG_SIGNED: a signed contract stays while the booking stands' using errcode = '22023'; end if;
  update horsegpt.breeding_contracts set state = case when v_side = 'mare' then 'declined' else 'void' end, done_at = now(), done_note = nullif(left(btrim(coalesce(p_note, '')), 600), '') where id = c.id;
  if v_side = 'mare' then
    perform horsegpt.stallion_side_tell(b.stallion_animal_id, 'breeding_contract_declined', 'Contract turned down: ' || coalesce(b.mare_name, 'a mare'), null, '/breeding/' || b.id::text || '/contract', b.id);
  else
    perform horsegpt.notify(b.created_by, 'messages', 'breeding_contract', 'The contract for ' || coalesce(b.mare_name, 'your mare') || ' was taken back', null, '/breeding/' || b.id::text || '/contract', v_me, 'breeding', b.id);
  end if;
end $$;

-- A contract signed on paper, noted so shipping isn't held up. The stallion's side vouches for it, with a name.
create or replace function horsegpt.breeding_contract_paper(p_breeding uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_facts jsonb; v_words text := 'Signed on paper. The stallion''s side keeps the signed copy.';
begin
  if horsegpt.breeding_party(p_breeding) is distinct from 'stallion' then raise exception 'HG_NOT_FOUND: that booking is not yours' using errcode = '42501'; end if;
  perform horsegpt.breeding_sign_check(p_breeding);
  perform 1 from horsegpt.breedings x where x.id = p_breeding for update;
  if exists (select 1 from horsegpt.breeding_contracts c where c.breeding_id = p_breeding and c.state in ('sent', 'signed')) then raise exception 'HG_TWICE: this booking already has a contract' using errcode = '22023'; end if;
  v_facts := horsegpt.breeding_facts(p_breeding) - 'foal' - 'foaled_on' - 'foal_sex' - 'foal_color';
  insert into horsegpt.breeding_contracts (breeding_id, terms, body, state, on_paper, sent_by, done_at) values (p_breeding, v_facts, v_words, 'signed', true, v_me, now()) returning id into v_id;
  insert into horsegpt.breeding_contract_signatures (contract_id, side, typed_name, signer, for_minor, words_mark)
  values (v_id, 'stallion', btrim(p_name), v_me, horsegpt.is_minor_account((select a.owner_id from horsegpt.breedings b join horsegpt.animals a on a.id = b.stallion_animal_id where b.id = p_breeding)), horsegpt.breeding_words_mark(v_facts, v_words));
  return v_id;
end $$;

-- Whether a booking may go ahead when its stallion asks for a contract first.
create or replace function horsegpt.breeding_contract_done(p_breeding uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not coalesce((select d.needs_contract from horsegpt.breedings b join horsegpt.stallion_details d on d.animal_id = b.stallion_animal_id where b.id = p_breeding), false)
      or exists (select 1 from horsegpt.breeding_contracts c where c.breeding_id = p_breeding and c.state = 'signed');
$$;

create or replace function horsegpt.breeding_certificate_sign(p_breeding uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.breedings; v_id uuid;
begin
  select * into b from horsegpt.breedings x where x.id = p_breeding for update;
  if b.id is null or horsegpt.breeding_party(p_breeding) is distinct from 'stallion' then raise exception 'HG_NOT_FOUND: that breeding is not yours' using errcode = '42501'; end if;
  perform horsegpt.breeding_sign_check(p_breeding);
  if b.status <> 'foaled' or b.foaled_on is null then raise exception 'HG_NOT_FOALED: a certificate comes after the foal is born' using errcode = '22023'; end if;
  if coalesce(b.fee_paid_cents, 0) < coalesce(b.fee_cents, 0) then raise exception 'HG_NOT_PAID: the stud fee isn''t marked paid yet' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.breeding_certificates c where c.breeding_id = p_breeding) then raise exception 'HG_TWICE: it already has a certificate' using errcode = '22023'; end if;
  insert into horsegpt.breeding_certificates (breeding_id, facts, typed_name, signed_by)
  values (p_breeding, horsegpt.breeding_facts(p_breeding) - 'fee_cents' - 'booking_fee_cents' - 'chute_fee_cents' - 'live_foal', btrim(p_name), v_me) returning id into v_id;
  perform horsegpt.notify(b.created_by, 'messages', 'breeding_certificate', 'Breeder''s certificate ready: ' || coalesce(b.mare_name, 'your mare') || '''s foal', null, '/breeding/' || p_breeding::text || '/papers', v_me, 'breeding', p_breeding);
  return v_id;
end $$;

-- A member can't delete a breeding that both sides signed for, or that has a certificate: the other side needs its copy.
create or replace function horsegpt.guard_breeding_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
     and (exists (select 1 from horsegpt.breeding_contracts c where c.breeding_id = old.id and c.state = 'signed') or exists (select 1 from horsegpt.breeding_certificates c where c.breeding_id = old.id)) then
    raise exception 'HG_SIGNED: it has signed papers, so it stays; cancel it instead' using errcode = '42501';
  end if;
  return old;
end $$;
create trigger breedings_delete_guard before delete on horsegpt.breedings for each row execute function horsegpt.guard_breeding_delete();

alter table horsegpt.breeding_contract_templates enable row level security;
alter table horsegpt.breeding_contract_templates force row level security;
alter table horsegpt.breeding_contracts enable row level security;
alter table horsegpt.breeding_contracts force row level security;
alter table horsegpt.breeding_contract_signatures enable row level security;
alter table horsegpt.breeding_contract_signatures force row level security;
alter table horsegpt.breeding_certificates enable row level security;
alter table horsegpt.breeding_certificates force row level security;
create policy breeding_contract_templates_select on horsegpt.breeding_contract_templates for select to authenticated using (horsegpt.stallion_side(stallion_animal_id));
create policy breeding_contracts_select on horsegpt.breeding_contracts for select to authenticated using (horsegpt.breeding_party(breeding_id) is not null);
create policy breeding_contract_signatures_select on horsegpt.breeding_contract_signatures for select to authenticated
  using (exists (select 1 from horsegpt.breeding_contracts c where c.id = contract_id and horsegpt.breeding_party(c.breeding_id) is not null));
create policy breeding_certificates_select on horsegpt.breeding_certificates for select to authenticated using (horsegpt.breeding_party(breeding_id) is not null);
revoke all on horsegpt.breeding_contract_templates, horsegpt.breeding_contracts, horsegpt.breeding_contract_signatures, horsegpt.breeding_certificates from public, anon, authenticated;
grant select on horsegpt.breeding_contract_templates, horsegpt.breeding_contracts, horsegpt.breeding_contract_signatures, horsegpt.breeding_certificates to authenticated;
grant select, insert, update, delete on horsegpt.breeding_contract_templates, horsegpt.breeding_contracts, horsegpt.breeding_contract_signatures, horsegpt.breeding_certificates to service_role;

revoke all on function horsegpt.guard_breeding_delete(), horsegpt.breeding_sign_block(uuid, boolean), horsegpt.breeding_sign_check(uuid, boolean), horsegpt.breeding_words_mark(jsonb, text), horsegpt.breeding_facts(uuid), horsegpt.breeding_contract_words(uuid), horsegpt.breeding_contract_send(uuid, text, text, boolean), horsegpt.breeding_contract_sign(uuid, text), horsegpt.breeding_contract_close(uuid, text),
  horsegpt.breeding_contract_paper(uuid, text), horsegpt.breeding_contract_done(uuid), horsegpt.breeding_certificate_sign(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.breeding_sign_block(uuid, boolean), horsegpt.breeding_contract_words(uuid), horsegpt.breeding_contract_send(uuid, text, text, boolean), horsegpt.breeding_contract_sign(uuid, text), horsegpt.breeding_contract_close(uuid, text),
  horsegpt.breeding_contract_paper(uuid, text), horsegpt.breeding_certificate_sign(uuid, text) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('breeding_contract_templates', 'id', '{id}', 'document_artifact', 'breeding_contract_words', null, null, 'saved_by', 'created_by', true, false, 'The contract wording of one stallion'),
  ('breeding_contracts', 'id', '{id}', 'document_artifact', 'breeding_contract', null, null, 'sent_by', 'created_by', true, false, 'A breeding contract'),
  ('breeding_contract_signatures', 'id', '{id}', 'document_artifact', 'breeding_signature', null, null, 'signer', 'created_by', true, false, 'A signature on a breeding contract'),
  ('breeding_certificates', 'id', '{id}', 'document_artifact', 'breeding_certificate', null, null, 'signed_by', 'created_by', true, false, 'A breeder''s certificate')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'breeding_contract_templates__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'Contract wording is about a stallion', 'breeding_contract_templates', 'id', '{stallion_animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select t.name || '__part_of', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, t.words, t.name, 'id', t.col, t.home
  from core.graph_pathways p
  cross join (values ('breeding_contracts', '{breeding_id}'::text[], 'breedings', 'A contract is part of a breeding'), ('breeding_certificates', '{breeding_id}'::text[], 'breedings', 'A certificate is part of a breeding'),
                     ('breeding_contract_signatures', '{contract_id}'::text[], 'breeding_contracts', 'A signature is part of a contract')) t (name, col, home, words)
 where p.pathway_key = 'stallion_semen_log__part_of'
on conflict (pathway_key) do nothing;
create trigger breeding_contract_templates_node after insert or delete or update of stallion_animal_id, saved_by on horsegpt.breeding_contract_templates for each row execute function core.sync_node_trigger();
create trigger breeding_contracts_node after insert or delete or update of breeding_id, sent_by on horsegpt.breeding_contracts for each row execute function core.sync_node_trigger();
create trigger breeding_contract_signatures_node after insert or delete or update of contract_id, signer on horsegpt.breeding_contract_signatures for each row execute function core.sync_node_trigger();
create trigger breeding_certificates_node after insert or delete or update of breeding_id, signed_by on horsegpt.breeding_certificates for each row execute function core.sync_node_trigger();
