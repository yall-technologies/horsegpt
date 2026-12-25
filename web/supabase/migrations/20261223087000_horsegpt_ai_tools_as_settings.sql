-- The AI's lookups become Admin settings, and every question can use our own data and the web.
-- Before: a list in the code picked the AI's tools by words in the question. "How many horses has <rider> run" matched
-- only "horse", so results, standings, saved facts and the web were switched off, and results never loaded at all.
-- Now each row of ai_tool_registry says which lookups it holds, which words and pages load it, and whether every
-- question gets it. Admin edits all of it (Admin > AI tools), logged. One setting picks the AI key tried first.
-- Also adds the missing index on saved facts, so the look-up by name stops timing out.
-- Undo: supabase/undo/UNDO_20261223087000_horsegpt_ai_tools_as_settings.sql

alter table horsegpt.ai_tool_registry
  add column if not exists always_on boolean not null default false,
  add column if not exists ai_tools text[] not null default '{}',
  add column if not exists words text[] not null default '{}',
  add column if not exists pages text[] not null default '{}';
comment on column horsegpt.ai_tool_registry.always_on is 'Load for every question, whatever words it uses';
comment on column horsegpt.ai_tool_registry.ai_tools is 'The chat lookups and actions this row switches on';
comment on column horsegpt.ai_tool_registry.words is 'Words (or word starts) in a question that load this app';
comment on column horsegpt.ai_tool_registry.pages is 'Pages where the AI helper loads this app first';

update horsegpt.ai_tool_registry r
   set always_on = v.always_on, ai_tools = v.ai_tools, words = v.words, pages = v.pages, updated_at = now()
  from (values
    ('open_screen', true, '{open_feature}'::text[], '{search,graph,open,busca,abre,abrir}'::text[], '{}'::text[]),
    ('check_horse_status', false,
      '{search_horses,my_horses,search_app_horses,horse_pedigree,horse_foals,add_horse,update_horse,log_ride,add_goal,mark_goal_met,add_training_plan,add_stock,log_stock_use}',
      '{horse,stable,status,gelding,mare,stallion,color,ride,goal,plan,stock,steer,cattle,roping,caballo,yegua,potr,semental,castrad,establo,montar,meta de,metas,ganado,novillo,lazo}', '{/horses,/ride,/goals,/stock}'),
    ('log_care_or_feed', false, '{quick_log,my_horses,log_care,log_vitals}',
      '{care,feed,coggins,vet,farrier,trim,temp,vital,pulse,barn,health,cuidado,alimenta,comida,veterinari,herrador,vacuna,desparasit,temperatura,pulso,granero,cuadra,salud}', '{/barn,/health}'),
    ('add_reminder', false, '{open_feature,add_reminder,add_calendar_item,move_calendar_item,mark_item_done}',
      '{remind,today,daysheet,calendar,move,done,recuerd,recorda,hoy,mover,mueve,calendario,hecho,terminado}', '{/reminders,/calendar}'),
    ('add_expense_or_split', false, '{open_feature,add_expense,save_market_search,post_listing,set_ad_status}',
      '{expense,split,money,bill,spent,market,listing,ad,sold,sell,saddle,pad,gasto,gaste,dinero,cuenta,factura,pague,mercado,anuncio,vender,venta,vendid,vendio,montura}', '{/money,/market}'),
    ('draft_show_entry', false,
      '{find_events,prepare_entry,find_show,my_draw,open_shifts,prepare_nomination,find_pattern,enter_show}',
      '{show,entry,enter,draw,order,barrel,race,bash,1d,2d,3d,4d,5d,volunteer,shift,nominat,futurit,pattern,nrha,pole,event,rodeo,concurso,inscri,sorteo,barriles,carrera,voluntari,turno de,patron}',
      '{/events,/programs}'),
    ('share_record_or_invite', false, '{open_feature}', '{invite,share,invita,compart}', '{}'),
    ('search_graph', true,
      '{search_horses,horse_pedigree,horse_foals,search_app_horses,search_member_pages,search_marketplace,web_search}', '{}', '{}'),
    ('search_knowledge', true,
      '{saved_facts,web_search,search_published_results,standings,find_past_events,event_placings,sire_progeny,sales_and_payouts,search_rules_and_results,find_pattern,horse_calculator,practice_test,lesson_steps}',
      '{rule,rulebook,notebook,pattern,nrha,regla,cuaderno,patron}', '{/rules}'),
    ('graph_read', false, '{search_horses,web_search}', '{}', '{}'),
    ('graph_navigate', false, '{open_feature}', '{}', '{}'),
    ('graph_safe_write', false, '{quick_log}', '{}', '{}'),
    ('graph_high_risk_write', false, '{prepare_entry}', '{}', '{}')
  ) as v(tool_key, always_on, ai_tools, words, pages)
 where r.tool_key = v.tool_key;

create or replace function horsegpt.ai_save_tool(
  p_key text, p_always boolean, p_ai_tools text[], p_words text[], p_pages text[], p_reason text
) returns text language plpgsql security definer set search_path = '' as $$
declare v_old jsonb;
begin
  if not horsegpt.is_admin() or (select auth.uid()) is null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  select jsonb_build_object('always_on', t.always_on, 'ai_tools', t.ai_tools, 'words', t.words, 'pages', t.pages)
    into v_old from horsegpt.ai_tool_registry t where t.tool_key = p_key for update;
  if v_old is null then raise exception 'No such AI tool' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_REASON: write a reason' using errcode = '22023';
  end if;
  update horsegpt.ai_tool_registry
     set always_on = coalesce(p_always, false), ai_tools = coalesce(p_ai_tools, '{}'), words = coalesce(p_words, '{}'),
         pages = coalesce(p_pages, '{}'), updated_at = now()
   where tool_key = p_key;
  perform horsegpt.audit_write('ai.tool', 'ai_tool_registry', p_key, v_old,
    jsonb_build_object('always_on', p_always, 'ai_tools', p_ai_tools, 'words', p_words, 'pages', p_pages), btrim(p_reason));
  return p_key;
end $$;
revoke all on function horsegpt.ai_save_tool(text, boolean, text[], text[], text[], text) from public, anon;
grant execute on function horsegpt.ai_save_tool(text, boolean, text[], text[], text[], text) to authenticated;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_platform_first_key', '2'::jsonb, false, false, 'Which built-in AI account answers first while no accounts are added here. 1 = main, 2 = backup. One that is out of credits is skipped either way.', 'integer', 1, 2, null, false, 'Built-in account used first', 'AI accounts', 'account')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'ai_platform_first_key'
on conflict (key) do nothing;

-- A slow answer could keep looking things up until the site cut it off at 2 minutes and the member got nothing.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('chat_lookup_seconds', '55'::jsonb, false, false, 'How long the AI may look things up for one answer. After that it writes the answer from what it found.', 'integer', 10, 80, null, false, 'Time for lookups', 'AI chat', 'seconds')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'chat_lookup_seconds'
on conflict (key) do nothing;

-- The words that put "call your vet now" first were one fixed pattern in the code and missed "my mare is colicking". Now Admin edits them.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, max_length, nullable, label, category) values
  ('ai_emergency_words', to_jsonb('is colicking, colicking badly, has colic, have colic, could be colic, might be colic, acting colicky, is colicky, looks colicky, is thrashing, down and can''t, down and won''t, can''t get back up, won''t get back up, can''t stand up, won''t stand up, bleeding heavily, bleeding badly, bleeding a lot, won''t stop bleeding, spurting blood, is choking, can''t breathe, trouble breathing, struggling to breathe, just collapsed, having a seizure, broke his leg, broke her leg, broke its leg, foal is stuck, red bag delivery, was poisoned, bit by a snake, bitten by a snake, tiene cólico, con cólico, no se puede levantar, no puede levantarse, sangrando mucho, no para de sangrar, se está ahogando, no puede respirar, lo mordió una víbora, la mordió una víbora'::text), false, false,
   'If a question has any of these words, the AI says "call your vet now" before it answers. Separate them with commas. Capitals and accents don''t matter. Empty turns it off.',
   'text', 4000, true, 'Words that mean a horse emergency', 'AI safety')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key = 'ai_emergency_words'
on conflict (key) do nothing;

-- The question limits were read before a question was logged, so questions sent together were each counted as the first.
CREATE OR REPLACE FUNCTION horsegpt.chat_add_message(p_conversation uuid, p_role text, p_content text, p_citations jsonb DEFAULT '[]'::jsonb, p_actions jsonb DEFAULT '[]'::jsonb, p_model text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid; v_acc text; v_quota text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_acc := horsegpt_lockbox.conv_access(p_conversation);
  if v_acc is null then raise exception 'Chat not found' using errcode = '42501'; end if;
  if v_acc = 'viewer' then raise exception 'HG_VIEW_ONLY: you can read this project but not add to it' using errcode = '42501'; end if;
  if p_role = 'user' then
    -- One member's questions are counted one at a time, so the limits hold when several arrive together.
    perform pg_advisory_xact_lock(hashtextextended('chat_question:' || v_link::text, 0));
    v_quota := horsegpt.chat_quota();
    if v_quota <> 'ok' then
      raise exception 'HG_CHAT_LIMIT: %', v_quota using errcode = '54000';  -- which limit, so the member is told the right one
    end if;
    insert into horsegpt_lockbox.question_log (link_id) values (v_link);
  end if;
  insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content, citations, actions, model)
  values (p_conversation, v_link, p_role, p_content, coalesce(p_citations, '[]'::jsonb),
          coalesce(p_actions, '[]'::jsonb), p_model)
  returning id into v_id;
  update horsegpt_lockbox.conversations set updated_at = now() where id = p_conversation;
  return v_id;
end $function$;

notify pgrst, 'reload schema';
