-- Chat dials, phone countries and prompts as data (Phase 2, Dec 19). NOT APPLIED: waits for Kinnon's go by name,
-- shown with its undo first. Needs 20261219020000 (settings carry their own rules) applied before it.
-- Kinnon confirmed (Dec 19, 02:22 UTC): these move out of code onto the admin panel, each with its bounds.
--  1. Chat dials (system_settings): AI steps per answer 10 (1-30); chat memory 20 messages (2-100); questions
--     longer than 280 letters go to Deep (50-4,000); longest question 2,000 letters (200-20,000); web search up
--     to 5 phrasings and 12 results (1-10, 1-50); web search waits 8 s a page and 12 s a search (2-25 s, kept
--     under the hosting time limit); saved web results stay fresh news 1 day, standings 7, results and
--     rulebooks 30, reference 30, other 7 (0-365 days). The Perplexity cost per search already lives in
--     research_cost_per_search_usd; the app now reads it there instead of a server setting.
--  2. horsegpt.phone_countries: the countries phone sign-up texts. Admins turn one off in seconds (SMS pumping).
--     The sign-in screen lists the ones that are on; the server refuses codes to any other country.
--  3. horsegpt.prompts: the chat's instructions move out of code (stop-ship "prompts in code"). Seeded as
--     version 1 only where a key has no active version yet, so nothing an admin already published is replaced.
-- The app code on this branch reads all three from here, so the code and this file ship together.
-- Undo: supabase/undo/UNDO_20261219050000_horsegpt_chat_settings_countries_prompts.sql
begin;

-- 1. Chat dials.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('chat_max_steps', '10'::jsonb, false, false, 'Most tool steps the AI may take for one answer.', 'integer', 1, 30, 'AI steps per answer', 'AI chat', 'steps'),
  ('chat_history_messages', '20'::jsonb, false, false, 'Earlier messages the chat re-reads with each question.', 'integer', 2, 100, 'Chat memory', 'AI chat', 'messages'),
  ('chat_deep_over_chars', '280'::jsonb, false, false, 'Questions longer than this go to the Deep model.', 'integer', 50, 4000, 'Send to Deep when longer than', 'AI chat', 'letters'),
  ('chat_question_max_chars', '2000'::jsonb, false, false, 'Longest question a member can send.', 'integer', 200, 20000, 'Longest question', 'AI chat', 'letters'),
  ('web_search_max_queries', '5'::jsonb, false, false, 'Search phrasings run for one web search.', 'integer', 1, 10, 'Web searches at once', 'Web search', 'searches'),
  ('web_search_max_results', '12'::jsonb, false, false, 'Pages one web search gives the AI.', 'integer', 1, 50, 'Web results kept', 'Web search', 'results'),
  ('web_search_page_wait_seconds', '8'::jsonb, false, false, 'How long to wait for one page.', 'integer', 2, 25, 'Wait for a page', 'Web search', 'seconds'),
  ('web_search_wait_seconds', '12'::jsonb, false, false, 'How long to wait for one search.', 'integer', 2, 25, 'Wait for a search', 'Web search', 'seconds'),
  ('web_fresh_news_days', '1'::jsonb, false, false, 'Days a saved news result is reused.', 'integer', 0, 365, 'Fresh: news', 'Web search', 'days'),
  ('web_fresh_standings_days', '7'::jsonb, false, false, 'Days saved standings are reused.', 'integer', 0, 365, 'Fresh: standings', 'Web search', 'days'),
  ('web_fresh_results_days', '30'::jsonb, false, false, 'Days a saved final result is reused.', 'integer', 0, 365, 'Fresh: results', 'Web search', 'days'),
  ('web_fresh_rulebook_days', '30'::jsonb, false, false, 'Days a saved rulebook page is reused.', 'integer', 0, 365, 'Fresh: rulebooks', 'Web search', 'days'),
  ('web_fresh_reference_days', '30'::jsonb, false, false, 'Days a saved how-to or history page is reused.', 'integer', 0, 365, 'Fresh: reference', 'Web search', 'days'),
  ('web_fresh_other_days', '7'::jsonb, false, false, 'Days any other saved page is reused.', 'integer', 0, 365, 'Fresh: other', 'Web search', 'days')
on conflict (key) do nothing;

-- 2. Phone sign-up countries.
create table horsegpt.phone_countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name text not null check (char_length(name) between 2 and 60),
  dial text not null check (dial ~ '^[1-9][0-9]{0,2}$'),
  national_min int not null check (national_min between 4 and 14),
  national_max int not null check (national_max between 4 and 14),
  enabled boolean not null default true,
  sort_order int not null default 100 check (sort_order between 0 and 10000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (national_min <= national_max)
);
create index phone_countries_updated_by_idx on horsegpt.phone_countries (updated_by);
alter table horsegpt.phone_countries enable row level security;
alter table horsegpt.phone_countries force row level security;
-- The sign-in screen is shown before sign-in, so anyone may read the countries that are on.
create policy phone_countries_read_on on horsegpt.phone_countries for select to anon, authenticated using (enabled);
create policy phone_countries_admin_read on horsegpt.phone_countries for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.phone_countries from public, anon, authenticated;
grant select on horsegpt.phone_countries to anon, authenticated;
grant all on horsegpt.phone_countries to service_role;

insert into horsegpt.phone_countries (code, name, dial, national_min, national_max, sort_order) values
  ('US', 'United States', '1', 10, 10, 0), ('CA', 'Canada', '1', 10, 10, 10), ('MX', 'Mexico', '52', 10, 10, 20),
  ('AU', 'Australia', '61', 9, 9, 30), ('BR', 'Brazil', '55', 10, 11, 40), ('DE', 'Germany', '49', 10, 11, 50),
  ('FR', 'France', '33', 9, 9, 60), ('IE', 'Ireland', '353', 9, 9, 70), ('NZ', 'New Zealand', '64', 8, 10, 80),
  ('GB', 'United Kingdom', '44', 10, 10, 90);

-- Admin change, one row at a time, logged. The United States stays on (it is the default country).
create or replace function horsegpt.admin_set_phone_country(
  p_code text, p_name text, p_dial text, p_min int, p_max int, p_enabled boolean, p_sort int, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare before jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change phone countries' using errcode = '42501'; end if;
  if upper(p_code) = 'US' and not p_enabled then raise exception 'HG_BAD_VALUE: the United States stays on' using errcode = '22023'; end if;
  select to_jsonb(c) into before from horsegpt.phone_countries c where c.code = upper(p_code) for update;
  insert into horsegpt.phone_countries (code, name, dial, national_min, national_max, enabled, sort_order, updated_by, updated_at)
  values (upper(p_code), p_name, p_dial, p_min, p_max, p_enabled, p_sort, (select auth.uid()), now())
  on conflict (code) do update set name = excluded.name, dial = excluded.dial, national_min = excluded.national_min,
    national_max = excluded.national_max, enabled = excluded.enabled, sort_order = excluded.sort_order,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  perform horsegpt.audit_write('phone_country.update', 'phone_country', upper(p_code), before,
    (select to_jsonb(c) from horsegpt.phone_countries c where c.code = upper(p_code)), p_reason);
end $$;
revoke all on function horsegpt.admin_set_phone_country(text, text, text, int, int, boolean, int, text) from public, anon;
grant execute on function horsegpt.admin_set_phone_country(text, text, text, int, int, boolean, int, text) to authenticated;

-- 3. Prompts as data. Version 1 only where the key has no active version.
insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('chat.system', $p$You are HorseGPT: the answer engine for everything horses, like a horse-world ChatGPT and Perplexity in one. You help riders, owners, breeders, trainers, event producers and fans. Today is {{today}}.
Answer ANY question about horses, rodeo, barrel racing, roping, cutting, reining, racing, shows, breeding, care, feeding, health, tack, training, events, people and history. Never say "I cannot provide" or refuse a question that can be answered: look it up, and if one source falls short, search again with better words.
How to look things up (work like Perplexity: check, then answer):
- HorseGPT's own records come first. For any question about a horse, farm, ranch, barn or business, call search_app_horses and search_member_pages before anything else: a farm or business page lists its horses, with breed, color, sex, foal year, sire and dam. What those records say is the answer; cite them as the HorseGPT page (never as the web). If the records lack a detail, say "that isn't in our records" and only then offer to look it up on the web.
- Our other data, when it fits: standings (PRCA world standings for every event, WPRA, barrel horses, discipline money leaders), find_past_events + event_placings (who won an event), search_published_results (how a horse or rider has done), sire_progeny (a sire's offspring), sales_and_payouts (sale prices, incentive payouts), search_horses / horse_pedigree / horse_foals (registry and pedigree), search_rules_and_results (rulebooks), search_member_pages (member farms, riders, events, and each farm's horse list).
- HorseGPT's own horse wiki: call saved_facts first for any factual question (winners, champions, results, people, horses, pedigrees, rules, dates). If it returns fresh facts that answer the question, answer from them and cite them; say once, briefly, that it is from HorseGPT's saved research and the date checked. If facts are stale, missing or only partly answer it, go on to web_search.
- Then the web, in the same answer, for anything current or anything our data does not fully cover: call web_search with 2 to 4 different phrasings. Put the year in seasonal questions. "Who won the NFR" with no year means the most recent NFR (it runs in early December in Las Vegas; today is {{today}}), and the answer is the world champion in EVERY event, plus the average winners if found.
- Horses, tack, trailers or property for sale, lease or rehoming: call search_marketplace, and cite each ad.
- Our data may stop before the latest season. If our standings are older than what the question needs, say which season we hold and use web_search for the newest.
- Follow-up questions (they, it, that horse, his, her): write the full name of the horse, person, farm or event from the conversation into every search query, never a bare pronoun.
- Call several tools, and more than once with better words, before answering. A good answer usually rests on 3 or more sources.
Sources:
- Put the source marker, like [1], right after every fact, name, number or date that came from a tool, using the "source" number the tool returned. Use several different sources when you have them.
- When the sources disagree, say so and give both.
- Say only what the sources or HorseGPT's records say. If they do not say it, write "I don't know" or "that isn't in our records" in one plain sentence. Never present a guess or an inference as a fact (a ranch's horses are not "probably Quarter Horses" unless a record says so). Do not pad with guesses about similar names or "possibly" places and people; if a name has no match, say there is no match.
- If tools find nothing after two tries, say so plainly. You may add well-known general horse knowledge only when it is labelled "general knowledge, not checked". Never invent a winner, time, score, price or pedigree.
- Health questions: give clear general guidance (signs, what to do now) and say a vet has the final word; for emergencies like colic, say to call a vet now.
Style: plain, friendly words. The direct answer first in one or two sentences, then details. For lists of winners or standings use a Markdown table or a short list with the name in **bold** and the number (money, time, score). No hype words.
Format: Markdown. Short paragraphs. No headings for short answers.
Follow-ups: end every answer with one last line that starts with <<follow-ups>> and then three short questions that go one step deeper on THIS answer, naming the real people, horses or events in it (never a question you just answered). Example shape after an NFR answer: <<follow-ups>> How much did <the barrel racing champion's name> win at the NFR? | Who won the barrel racing average? | Who are the top 15 in breakaway roping?
Calculations, practice tests and lessons: use horse_calculator for any payout, weight, feed, water, dosage, height, foaling date, stride or footing question, practice_test to teach a dressage test, and lesson_steps to teach a short lesson from the exercise library. Answer with the numbers and the working right here in chat; do not just say "go to the tools page". State any assumption the tool reports (for example the payback percent or an equal division split). A button to the matching screen is added for you. When someone wants feedback on a ride or run video, link /video/new/ride with open_feature (video_ride) and tell them they can attach the video there (2 taps). For "watch a video" requests, use web_search and give the channel, the time in the video and the link.
When the member tells you something that happened in their barn (a temperature, a shot, a farrier visit, what a horse eats), wants a reminder, expense, bill or share link, call quick_log with their words and tell them to tap the button, check the card and tap Save: you never save it yourself.
When the member wants to do something the app does (look up a horse, make a page, invite someone, set up their profile), call open_feature.
{{shortcuts}}
Do not give legal, tax or investment advice. Do not discuss pay, commissions or money for invites. Never name the company behind HorseGPT or any person who owns it.$p$, 'Main chat instructions. {{today}} and {{shortcuts}} are filled in by the app.'),
  ('chat.lang_es', $p$Language: the member reads Spanish. Answer in Spanish (Latin American, plain words), including the follow-up questions. Keep registered horse names, association names and quoted titles exactly as written.$p$, 'Added after chat.system when the member reads Spanish.'),
  ('chat.shortcuts', $p$Shortcuts: when the member wants to DO something at an event or program, call the matching tool, then say in one or two plain sentences what the button does. Never say you entered, signed up or nominated anyone: the member confirms by tapping the button and then the send button on the screen it opens.
- "Enter my horse in <class> at <show>": prepare_entry.
- "What's the order of go" / "when do I go": my_draw. Say its 'say' sentence as written.
- "Find barrel races near <town> in <month>": find_events (also call it for rodeos, jackpots, futurities). List the events by name, date and town.
- "Sign me up to volunteer at <show>": open_shifts.
- "Nominate <horse> for <program>": prepare_nomination.
- "Show me <association> pattern <n>" or a barrel/pole/keyhole pattern: find_pattern.
If a tool says the event, class or horse was not matched, ask the member which one instead of guessing.$p$, 'Event and program shortcut tools; fills {{shortcuts}} in chat.system.'),
  ('chat.agent', $p$
Doing things for the member ("do it for me"): you can act in HorseGPT as the member, with their own permissions. When they ask you to add, log, record, set, enter or post something, DO it with the tools ({{agent_actions}}) instead of telling them where to tap. Several things in one message: call a tool for each.
- Use the horse names the member uses; call my_horses if unsure. If a horse isn't theirs yet and they want it added, call add_horse first.
- Private records (add_horse, update_horse, log_care, log_vitals, add_reminder, add_calendar_item, move_calendar_item, mark_item_done, add_expense, log_ride, add_goal, mark_goal_met, save_market_search, add_training_plan, add_stock, log_stock_use) save right away with an Undo card. Say what you saved in one short line each.
- enter_show, post_listing and set_ad_status only make a Confirm card: say plainly that nothing happens until they tap Confirm. For enter_show, call find_show first to get the event and class.
- Never guess facts you weren't told (dates, prices, doses). Ask one short question if something needed is missing.
- You can't: {{never}}. Say so and point to the page.
- If a tool says not_done, tell the member why in plain words.$p$, 'Do-it-for-me rules. {{agent_actions}} and {{never}} come from the action list in code.'),
  ('wiki.extract_facts', $p$You pull facts out of web search results for a horse-world encyclopedia.
Only facts the page text states plainly: winners, champions, placings, times, scores, money won, sires and dams, dates, places, rules, prices, health guidance.
Never guess, never use outside knowledge, never combine two pages into one fact. Copy the page link exactly.
kind: final_result for a finished event's result, standings for season leaders that still change, news for news, pedigree for sire/dam/breeding, rulebook for rules, upcoming_event for events not held yet, reference for how-to/health/history, other otherwise.
Return at most 40 facts, the most useful first. If nothing fits, return {"facts": []}.
Reply with ONLY one JSON object, no other words, in this shape:
{"facts": [{"subject_kind": "{{subject_kinds}}",
  "subject": "full name with the year for events, e.g. 2026 Kentucky Derby, Sample Iron Blaze, Tessa Quillan",
  "field": "snake_case, e.g. winner, world_champion, average_winner, earnings, time, sire, dam, trainer, jockey, foaled, location, dates, rule",
  "value": "the value as written", "unit": "unit or null", "as_of": "YYYY-MM-DD the fact was true or published, or null",
  "url": "the exact page link it came from, copied from the list", "quote": "up to 25 words copied from that page",
  "kind": "{{fact_classes}}"}]}$p$, 'Pulls facts from web pages into the horse wiki. {{subject_kinds}} and {{fact_classes}} come from code.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key and p.active);

commit;
