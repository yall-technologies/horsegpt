-- Open Ag: circles people join with a code, checked finds shared inside them, and asking for a partner key.

create table horsegpt.open_ag_circle_people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  circle_id uuid not null references horsegpt.open_ag_circles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  unique (circle_id, owner_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index open_ag_circle_people_owner_idx on horsegpt.open_ag_circle_people (owner_id);

create index open_ag_circle_people_circle_id_idx on horsegpt.open_ag_circle_people (circle_id);

alter table horsegpt.open_ag_circle_people enable row level security;
alter table horsegpt.open_ag_circle_people force row level security;

create policy open_ag_circle_people_see on horsegpt.open_ag_circle_people for select to authenticated using (false);

revoke all on horsegpt.open_ag_circle_people from public, anon, authenticated;
grant select on horsegpt.open_ag_circle_people to authenticated;
grant all on horsegpt.open_ag_circle_people to service_role;

create trigger open_ag_circle_people_guard before insert or update on horsegpt.open_ag_circle_people for each row execute function horsegpt.land_row_guard('');

create trigger open_ag_circle_people_node after delete on horsegpt.open_ag_circle_people for each row execute function core.sync_node_trigger();

-- Asked on every read and write, not only at joining: someone under 18 is in a circle only while a linked parent of theirs is in it.

create function horsegpt.ag_circle_fits(p_circle uuid, p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not horsegpt.is_minor_account(p_user) or exists (select 1 from horsegpt.open_ag_circle_people p where p.circle_id = p_circle and horsegpt.is_linked_parent(p.owner_id, p_user));
$$;
revoke all on function horsegpt.ag_circle_fits(uuid, uuid) from public, anon, authenticated;

create function horsegpt.ag_circle_in(p_circle uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (exists (select 1 from horsegpt.open_ag_circles c where c.id = p_circle and c.owner_user_id = (select auth.uid()))
    or (exists (select 1 from horsegpt.open_ag_circle_people p where p.circle_id = p_circle and p.owner_id = (select auth.uid())) and horsegpt.ag_circle_fits(p_circle, (select auth.uid()))));
$$;
revoke all on function horsegpt.ag_circle_in(uuid) from public, anon, authenticated;
grant execute on function horsegpt.ag_circle_in(uuid) to authenticated, service_role;

create policy open_ag_circle_people_in on horsegpt.open_ag_circle_people for select to authenticated using (horsegpt.ag_circle_in(circle_id));

create policy open_ag_circles_in on horsegpt.open_ag_circles for select to authenticated using (horsegpt.ag_circle_in(id));

create table horsegpt.open_ag_circle_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  circle_id uuid not null references horsegpt.open_ag_circles(id) on delete cascade,
  find_id uuid references horsegpt.open_ag_web_finds(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text check (char_length(body) <= 2000),
  url text check (url ~ '^https://[^ ]+$' and char_length(url) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index open_ag_circle_items_owner_idx on horsegpt.open_ag_circle_items (owner_id);

create index open_ag_circle_items_circle_id_idx on horsegpt.open_ag_circle_items (circle_id);

create index open_ag_circle_items_find_id_idx on horsegpt.open_ag_circle_items (find_id);

alter table horsegpt.open_ag_circle_items enable row level security;
alter table horsegpt.open_ag_circle_items force row level security;

create policy open_ag_circle_items_see on horsegpt.open_ag_circle_items for select to authenticated using (horsegpt.ag_circle_in(circle_id) and not horsegpt.blocked_either(owner_id));

create policy open_ag_circle_items_add on horsegpt.open_ag_circle_items for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.ag_circle_in(circle_id) and exists (select 1 from horsegpt.open_ag_circles c where c.id = circle_id and c.status = 'active'));

create policy open_ag_circle_items_remove on horsegpt.open_ag_circle_items for delete to authenticated using (owner_id = (select auth.uid()) or exists (select 1 from horsegpt.open_ag_circles c where c.id = circle_id and c.owner_user_id = (select auth.uid())));

revoke all on horsegpt.open_ag_circle_items from public, anon, authenticated;
grant select, insert, delete on horsegpt.open_ag_circle_items to authenticated;
grant all on horsegpt.open_ag_circle_items to service_role;

create trigger open_ag_circle_items_guard before insert or update on horsegpt.open_ag_circle_items for each row execute function horsegpt.land_row_guard('open_ag_shares_per_day');

create trigger open_ag_circle_items_node after delete on horsegpt.open_ag_circle_items for each row execute function core.sync_node_trigger();

create function horsegpt.ag_circle_code() returns text language sql volatile security definer set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b.v, i) % 31), 1), '') from (select decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex') as v) b, generate_series(0, 5) as g(j), lateral (select (array[0, 1, 2, 16, 17, 18])[g.j + 1] as i) k;
$$;
revoke all on function horsegpt.ag_circle_code() from public, anon, authenticated;

create function horsegpt.ag_circle_new(p_name text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_max integer := horsegpt.setting_int('open_ag_circles_max');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULT: an adult has to start it' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'HG_BAD_VALUE: name' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.open_ag_circles c where c.owner_user_id = v_me and c.status = 'active') >= v_max then raise exception 'HG_TOO_MANY: % circles', v_max using errcode = '22023'; end if;
  insert into horsegpt.open_ag_circles (owner_user_id, connection_code, circle_name) values (v_me, horsegpt.ag_circle_code(), btrim(p_name)) returning id into v_id;
  insert into horsegpt.open_ag_circle_people (owner_id, circle_id, role) values (v_me, v_id, 'owner');
  return v_id;
end;
$$;
revoke all on function horsegpt.ag_circle_new(text) from public, anon, authenticated;
grant execute on function horsegpt.ag_circle_new(text) to authenticated, service_role;

-- A minor can only be in a circle with their linked parent, because a circle is a private place to write. When the parent goes, they go too.

create function horsegpt.ag_circle_join(p_code text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.open_ag_circles; v_max integer := horsegpt.setting_int('open_ag_circle_people_max');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.land_day_counts as d (owner_id, setting_key, saved) values (v_me, 'open_ag_tries_per_day', 1) on conflict (owner_id, setting_key, day) do update set saved = d.saved + 1;
  if (select d.saved from horsegpt.land_day_counts d where d.owner_id = v_me and d.setting_key = 'open_ag_tries_per_day' and d.day = current_date) > horsegpt.setting_int('open_ag_tries_per_day') then return null; end if;
  select * into c from horsegpt.open_ag_circles where connection_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) and status = 'active' for update;
  if not found or horsegpt.blocked_either(c.owner_user_id) then return null; end if;
  if horsegpt.is_minor_account(v_me) and not exists (select 1 from horsegpt.open_ag_circle_people p where p.circle_id = c.id and horsegpt.is_linked_parent(p.owner_id, v_me)) then
    raise exception 'HG_PARENT: your linked parent joins first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.open_ag_circle_people p where p.circle_id = c.id) >= v_max then raise exception 'HG_TOO_MANY: % people', v_max using errcode = '22023'; end if;
  insert into horsegpt.open_ag_circle_people (owner_id, circle_id) values (v_me, c.id) on conflict (circle_id, owner_id) do nothing;
  return c.id;
end;
$$;
revoke all on function horsegpt.ag_circle_join(text) from public, anon, authenticated;
grant execute on function horsegpt.ag_circle_join(text) to authenticated, service_role;

create function horsegpt.ag_circle_leave(p_circle uuid, p_who uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_who uuid := coalesce(p_who, v_me);
begin
  if v_who <> v_me and not exists (select 1 from horsegpt.open_ag_circles c where c.id = p_circle and c.owner_user_id = v_me) then raise exception 'HG_NOT_YOURS: only the person who made it can do that' using errcode = '42501'; end if;
  delete from horsegpt.open_ag_circle_people where circle_id = p_circle and owner_id = v_who and role = 'member';
  if not found then raise exception 'HG_NOT_FOUND: person' using errcode = '22023'; end if;
  delete from horsegpt.open_ag_circle_people k where k.circle_id = p_circle and k.role = 'member' and horsegpt.is_minor_account(k.owner_id) and horsegpt.is_linked_parent(v_who, k.owner_id)
    and not exists (select 1 from horsegpt.open_ag_circle_people p where p.circle_id = p_circle and horsegpt.is_linked_parent(p.owner_id, k.owner_id));
end;
$$;
revoke all on function horsegpt.ag_circle_leave(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.ag_circle_leave(uuid, uuid) to authenticated, service_role;

create function horsegpt.ag_circle_change(p_circle uuid, p_what text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_code text;
begin
  if p_what = 'new_code' then
    update horsegpt.open_ag_circles set connection_code = horsegpt.ag_circle_code() where id = p_circle and owner_user_id = (select auth.uid()) and status = 'active' returning connection_code into v_code;
  elsif p_what = 'close' then
    update horsegpt.open_ag_circles set status = 'closed' where id = p_circle and owner_user_id = (select auth.uid()) returning status into v_code;
  end if;
  if v_code is null then raise exception 'HG_NOT_FOUND: circle' using errcode = '22023'; end if;
  return v_code;
end;
$$;
revoke all on function horsegpt.ag_circle_change(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ag_circle_change(uuid, text) to authenticated, service_role;

create function horsegpt.ag_circle_names(p_circle uuid) returns table (user_id uuid, name text, role text, joined_at timestamptz) language sql stable security definer set search_path = '' as $$
  select p.owner_id, horsegpt.safe_name(p.owner_id), p.role, p.created_at from horsegpt.open_ag_circle_people p where p.circle_id = p_circle and horsegpt.ag_circle_in(p_circle) and horsegpt.ag_circle_fits(p_circle, p.owner_id) order by p.created_at;
$$;
revoke all on function horsegpt.ag_circle_names(uuid) from public, anon, authenticated;
grant execute on function horsegpt.ag_circle_names(uuid) to authenticated, service_role;

create table horsegpt.open_ag_key_asks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  app_name text not null check (char_length(btrim(app_name)) between 1 and 80),
  what_for text not null check (char_length(btrim(what_for)) between 1 and 1000),
  status text not null default 'asked' check (status in ('asked', 'yes', 'no', 'made')),
  answer_note text check (char_length(answer_note) <= 500),
  answered_by uuid references auth.users(id) on delete set null,
  answered_at timestamptz,
  key_id uuid references horsegpt.public_api_keys(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index open_ag_key_asks_owner_idx on horsegpt.open_ag_key_asks (owner_id);

create index open_ag_key_asks_answered_by_idx on horsegpt.open_ag_key_asks (answered_by);

create index open_ag_key_asks_key_id_idx on horsegpt.open_ag_key_asks (key_id);

alter table horsegpt.open_ag_key_asks enable row level security;
alter table horsegpt.open_ag_key_asks force row level security;

create policy open_ag_key_asks_see on horsegpt.open_ag_key_asks for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.is_admin());

create policy open_ag_key_asks_add on horsegpt.open_ag_key_asks for insert to authenticated with check (owner_id = (select auth.uid()) and status = 'asked' and answered_by is null and key_id is null and horsegpt.is_member() and not horsegpt.is_minor_account((select auth.uid())));

revoke all on horsegpt.open_ag_key_asks from public, anon, authenticated;
grant select, insert on horsegpt.open_ag_key_asks to authenticated;
grant all on horsegpt.open_ag_key_asks to service_role;

create trigger open_ag_key_asks_guard before insert or update on horsegpt.open_ag_key_asks for each row execute function horsegpt.land_row_guard('open_ag_key_asks_per_day');

create trigger open_ag_key_asks_node after delete on horsegpt.open_ag_key_asks for each row execute function core.sync_node_trigger();

create function horsegpt.ag_key_answer(p_ask uuid, p_yes boolean, p_note text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can answer' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: reason' using errcode = '22023'; end if;
  update horsegpt.open_ag_key_asks set status = case when p_yes then 'yes' else 'no' end, answer_note = left(btrim(p_note), 500), answered_by = (select auth.uid()), answered_at = now() where id = p_ask and status = 'asked' returning owner_id into v_owner;
  if v_owner is null then raise exception 'HG_NOT_FOUND: ask' using errcode = '22023'; end if;
  perform horsegpt.audit_write('open_ag.key_ask', 'open_ag_key_ask', p_ask::text, jsonb_build_object('status', 'asked'), jsonb_build_object('status', case when p_yes then 'yes' else 'no' end), btrim(p_note));
  perform horsegpt.notify(v_owner, 'account', 'partner_key', case when p_yes then 'Your partner key is ready to make' else 'Your partner key ask was turned down' end, left(btrim(p_note), 500), '/knowledge/open-ag', (select auth.uid()), 'open_ag_key_asks', p_ask);
end;
$$;
revoke all on function horsegpt.ag_key_answer(uuid, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.ag_key_answer(uuid, boolean, text) to authenticated, service_role;

-- The key itself is made on the member own page and shown once. Only its fingerprint is saved, and staff never see it.

create function horsegpt.ag_key_make(p_ask uuid, p_hash text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare a horsegpt.open_ag_key_asks; v_key uuid;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then raise exception 'HG_BAD_VALUE: key' using errcode = '22023'; end if;
  select * into a from horsegpt.open_ag_key_asks where id = p_ask and owner_id = (select auth.uid()) and status = 'yes' for update;
  if not found then raise exception 'HG_NOT_FOUND: ask' using errcode = '22023'; end if;
  insert into horsegpt.public_api_keys (owner_user_id, key_hash, label, enabled) values (a.owner_id, p_hash, a.app_name, true) returning id into v_key;
  update horsegpt.open_ag_key_asks set status = 'made', key_id = v_key where id = a.id;
  return v_key;
end;
$$;
revoke all on function horsegpt.ag_key_make(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ag_key_make(uuid, text) to authenticated, service_role;

-- A key that got out is stopped by its own member at once. Only an admin can let it back in, so a stopped key stays stopped.

create function horsegpt.ag_key_stop(p_key uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.public_api_keys set enabled = false where id = p_key and owner_user_id = (select auth.uid()) and enabled;
  if not found then raise exception 'HG_NOT_FOUND: key' using errcode = '22023'; end if;
end;
$$;
revoke all on function horsegpt.ag_key_stop(uuid) from public, anon, authenticated;
grant execute on function horsegpt.ag_key_stop(uuid) to authenticated, service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('open_ag_circles_max', '10', false, false, 'Closing a circle makes room for another.', 'integer', 1, 500, null, false, 'Open circles one member can own', 'Open Ag', 'circles'),
  ('open_ag_circle_people_max', '50', false, false, 'The code stops working when a circle is full.', 'integer', 2, 1000, null, false, 'People in one circle', 'Open Ag', 'people'),
  ('open_ag_shares_per_day', '50', false, false, 'Counts every circle together.', 'integer', 1, 1000, null, false, 'Things a member can share in circles in a day', 'Open Ag', 'shares'),
  ('open_ag_tries_per_day', '20', false, false, 'Stops guessing. A right code counts too.', 'integer', 1, 500, null, false, 'Circle codes a member can try in a day', 'Open Ag', 'tries'),
  ('open_ag_key_asks_per_day', '2', false, false, 'Staff answer each one.', 'integer', 1, 20, null, false, 'Partner key asks a member can send in a day', 'Open Ag', 'asks')
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'open-ag', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('open_ag_circles_max', 'open_ag_circle_people_max', 'open_ag_shares_per_day', 'open_ag_tries_per_day', 'open_ag_key_asks_per_day');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('open_ag_circle_people', 'id', '{id}', 'team_role', 'circle_person', null, null, 'owner_id', 'belongs_to', true, true, 'Someone in an Open Ag circle'),
  ('open_ag_circle_items', 'id', '{id}', 'post_media_content', 'circle_item', null, 'title', 'owner_id', 'belongs_to', true, true, 'Something shared in an Open Ag circle'),
  ('open_ag_key_asks', 'id', '{id}', 'document_artifact', 'partner_key_ask', null, 'app_name', 'owner_id', 'belongs_to', true, true, 'A member asking for a partner key, and the answer')
  on conflict (home_table) do nothing;
