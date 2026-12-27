-- StableCover, quote requests: a member sends the horse facts they ticked to one insurance agent in the directory, and the agent answers. Off by its switch. HorseGPT sells no cover.
-- Undo: supabase/undo/UNDO_20261227010300_horsegpt_insurance_quotes.sql
create table if not exists horsegpt.stablecover_quotes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  agent_page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  kind_key text not null check (kind_key ~ '^[a-z][a-z0-9_]{1,29}$'),
  covers_cents bigint check (covers_cents between 0 and 100000000000),
  facts jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object' and pg_column_size(facts) <= 4000),
  words text check (char_length(words) <= 1000),
  reach text not null check (char_length(btrim(reach)) between 3 and 200),
  status text not null default 'open' check (status in ('open', 'answered', 'declined', 'closed')),
  answer text check (char_length(answer) <= 2000),
  premium_cents bigint check (premium_cents between 0 and 100000000000),
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists stablecover_quotes_owner_idx on horsegpt.stablecover_quotes (owner_id, created_at desc);
create index if not exists stablecover_quotes_agent_idx on horsegpt.stablecover_quotes (agent_page_id, created_at desc);
comment on table horsegpt.stablecover_quotes is 'A member asking one insurance agent for a price, with the facts they chose to send, and the answer.';
alter table horsegpt.stablecover_quotes enable row level security;
alter table horsegpt.stablecover_quotes force row level security;

-- Whether the person asking runs the page a request went to. A block, or the messages rule for young members, closes it for reading and for answering.
create or replace function horsegpt.cover_quote_agent(p_page uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.profiles a where a.id = p_page and a.owner_id = (select auth.uid()) and a.claim_status in ('claimed', 'verified')) and not horsegpt.blocked_either(p_owner) and horsegpt.youth_message_rule((select auth.uid()), p_owner) = 'ok';
$$;
create policy stablecover_quotes_read on horsegpt.stablecover_quotes for select to authenticated
  using ((owner_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.cover_quote_agent(agent_page_id, owner_id));
revoke all on horsegpt.stablecover_quotes from public, anon, authenticated;
grant select on horsegpt.stablecover_quotes to authenticated;
grant select, insert, update, delete on horsegpt.stablecover_quotes to service_role;
create trigger stablecover_quotes_node after delete on horsegpt.stablecover_quotes for each row execute function core.sync_node_trigger();

create or replace function horsegpt.cover_quote_send(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_page uuid := nullif(p ->> 'agent_page_id', '')::uuid; v_horse uuid := nullif(p ->> 'animal_id', '')::uuid; v_agent uuid; v_max integer := horsegpt.setting_int('insurance_quotes_per_day'); v_id uuid; v_facts jsonb; v_share text[];
begin
  if not horsegpt.flag_on('insurance_quotes') then raise exception 'HG_OFF: quote requests are switched off' using errcode = '22023'; end if;
  if not horsegpt.is_member() then raise exception 'HG_NOT_ALLOWED: sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS: a parent has to ask for insurance' using errcode = '42501'; end if;
  if horsegpt.cover_word('insurance_kinds', p ->> 'kind_key') is null then raise exception 'HG_BAD_KIND: pick the kind of policy' using errcode = '22023'; end if;
  select a.owner_id into v_agent from horsegpt.profiles a where a.id = v_page and a.service_kind = 'insurance' and a.claim_status in ('claimed', 'verified') and a.hidden_at is null and a.visibility = 'members' and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id);
  if v_agent is null or v_agent = v_me or horsegpt.youth_message_rule(v_me, v_agent) <> 'ok' then raise exception 'HG_NO_AGENT: that agent can''t get requests here' using errcode = '22023'; end if;
  -- One at a time per member, so two taps can't pass the daily limit together.
  perform pg_advisory_xact_lock(hashtextextended('cover_quote:' || v_me::text, 0));
  if (select count(*) from horsegpt.stablecover_quotes q where q.owner_id = v_me and q.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % requests a day. Try again tomorrow', v_max using errcode = '54000'; end if;
  if exists (select 1 from horsegpt.stablecover_quotes q where q.owner_id = v_me and q.agent_page_id = v_page and q.kind_key = p ->> 'kind_key' and q.status = 'open' and q.created_at > now() - interval '10 minutes') then raise exception 'HG_DONE: you just asked this agent. Give them time to answer' using errcode = '22023'; end if;
  if v_horse is not null and not horsegpt.cover_owns(v_me, v_horse) then raise exception 'HG_NOT_FOUND: only an owner can ask about insuring a horse' using errcode = '42501'; end if;
  select coalesce(array_agg(x), '{}') into v_share from jsonb_array_elements_text(case when jsonb_typeof(p -> 'share') = 'array' then p -> 'share' else '[]'::jsonb end) x;
  -- Only the facts the member ticked, read from the horse itself.
  select coalesce(jsonb_object_agg(f.k, f.v), '{}'::jsonb) into v_facts from horsegpt.animals a cross join lateral (values ('name', a.name), ('breed', a.breed), ('sex', a.sex::text), ('foal_year', a.foal_year::text), ('color', a.color)) f(k, v)
   where a.id = v_horse and f.k = any (v_share) and nullif(btrim(f.v), '') is not null;
  insert into horsegpt.stablecover_quotes (owner_id, agent_page_id, kind_key, covers_cents, facts, words, reach)
  values (v_me, v_page, p ->> 'kind_key', (p ->> 'covers_cents')::bigint, v_facts, nullif(btrim(p ->> 'words'), ''), btrim(p ->> 'reach')) returning id into v_id;
  perform horsegpt.notify(v_agent, 'comments', 'insurance_quote_ask', left(horsegpt.display_name(v_me) || ' asked you for an insurance quote', 200), null, '/insurance/quotes', v_me, 'stablecover_quote', v_id);
  return v_id;
end $$;

create or replace function horsegpt.cover_quote_answer(p_id uuid, p_yes boolean, p_words text, p_premium_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); q horsegpt.stablecover_quotes%rowtype;
begin
  if not horsegpt.flag_on('insurance_quotes') then raise exception 'HG_OFF: quote requests are switched off' using errcode = '22023'; end if;
  select * into q from horsegpt.stablecover_quotes where id = p_id for update;
  if not found or not horsegpt.cover_quote_agent(q.agent_page_id, q.owner_id) then raise exception 'HG_NOT_FOUND: that request is gone' using errcode = '22023'; end if;
  if q.status <> 'open' then raise exception 'HG_DONE: that request is already answered or closed' using errcode = '22023'; end if;
  if p_yes and char_length(btrim(coalesce(p_words, ''))) = 0 then raise exception 'HG_NEEDS_WORDS: write your answer' using errcode = '22023'; end if;
  update horsegpt.stablecover_quotes set status = case when p_yes then 'answered' else 'declined' end, answer = nullif(btrim(left(p_words, 2000)), ''), premium_cents = case when p_yes then p_premium_cents end, answered_at = now() where id = p_id;
  perform horsegpt.notify(q.owner_id, 'comments', 'insurance_quote_answer', left((select a.name from horsegpt.profiles a where a.id = q.agent_page_id) || case when p_yes then ' answered your insurance request' else ' can''t quote this one' end, 200), null, '/insurance/quotes', v_me, 'stablecover_quote', p_id);
end $$;

create or replace function horsegpt.cover_quote_close(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.stablecover_quotes set status = 'closed' where id = p_id and owner_id = (select auth.uid()) and status <> 'closed';
  if not found then raise exception 'HG_NOT_FOUND: that request is gone' using errcode = '22023'; end if;
end $$;

revoke all on function horsegpt.cover_quote_agent(uuid, uuid), horsegpt.cover_quote_send(jsonb), horsegpt.cover_quote_answer(uuid, boolean, text, bigint), horsegpt.cover_quote_close(uuid) from public, anon, authenticated;
grant execute on function horsegpt.cover_quote_agent(uuid, uuid), horsegpt.cover_quote_send(jsonb), horsegpt.cover_quote_answer(uuid, boolean, text, bigint), horsegpt.cover_quote_close(uuid) to authenticated, service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('stablecover_quotes', 'id', '{id}', 'contract_legal_waiver', 'stablecover_quote', null, null, 'owner_id', 'belongs_to', true, true, 'A quote request to an insurance agent, made a node when first looked up')
on conflict (home_table) do nothing;
