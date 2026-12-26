-- Seven ways to think a judgement call through (first principles, inversion, second-order, cross-industry, counterfactual,
-- radical and systems thinking). One instruction the AI gets only when a question holds one of the words below, so a lookup
-- is as quick as before. No extra AI call, the same for every model. Changes no saved row. Runs before the app code that reads it.
-- Undo: supabase/undo/UNDO_20261224231000_horsegpt_ai_thinking.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('chat_thinking', 'true'::jsonb, false, false, 'For a question that asks for judgement, the AI is told how to think it through. The wording is chat.thinking under AI instructions.', 'boolean', null, null, null, false, 'Think judgement calls through', 'AI thinking', null),
  ('chat_thinking_words', '"should i, should we, is it worth, worth it, worth the money, worth buying, worth keeping, better off, which would you, what would you do, what do you think, help me decide, help me choose, help me think, help me figure out, can''t decide, not sure if, not sure whether, torn between, pros and cons, trade off, tradeoff, what am i missing, what could go wrong, what if, if i had, would have happened, why does my, why do my, why is my, why are my, why did my, why do i, why am i, why can''t i, keeps happening, keep happening, how can i improve, how do i improve, how do i get better, how can i get better, how do i grow, how can i grow, how do i make more, how can i make more, how do i save money, how can i save money, how can i cut, cut costs, best way to, come up with, brainstorm, ideas for, new idea, business plan, strategy, a plan for, plan my season, long term, deberia, vale la pena, que harias, que me conviene, ayudame a decidir, que pasaria si, y si, por que mi, por que mis, como puedo mejorar, ideas para"'::jsonb, false, false, 'A question with one of these asks for judgement, not a lookup. Put a comma between them. Capitals and accents don''t matter.', 'text', null, null, 4000, false, 'Words that ask for judgement', 'AI thinking', null),
  ('chat_thinking_lookup_words', '"how often, how much, how many, how long, how far, how old, how big, how high, how should i, when should i, what time, cuanto, cuantos, cuantas, cuanta"'::jsonb, false, false, 'A question that opens with one of these wants a fact, even with a judgement word in it. Put a comma between them.', 'text', null, null, 1000, false, 'Openings that ask for a fact', 'AI thinking', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_strip_nulls(jsonb_build_object('min', s.min_value, 'max', s.max_value, 'max_length', s.max_length)), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('chat_thinking', 'chat_thinking_words', 'chat_thinking_lookup_words')
on conflict (key) do nothing;

insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('chat.thinking', $p$
This question may ask for judgement, not only a fact. If it does, look up the facts first, then pick the one or two ways of thinking below that would change the advice, and use them before you write. If a plain fact answers it, ignore this part.
- First principles (a habit or a "that's how it's done" is in the way): separate what is known to be true here from what is assumed, and build the advice only on the first.
- Inversion (a plan, a purchase, a trip, a run): ask what would make this fail for certain, and say how to head off the likeliest one or two.
- Second-order (a choice with a cost later on): say what the first result leads to next, for the horse, the money and the season.
- Cross-industry (stuck, or after a new idea): bring one method that works in another field, and say what has to change for it to work with horses.
- Counterfactual (looking back, or finding a cause): compare with what would likely have happened without that one change, and say what else changed at the same time.
- Radical (after a bigger change): name one custom everyone follows and what opens up without it. Only custom: never a law, an association's rule, a vet's advice, a medicine label, or the safety of a horse, a rider or a child.
- Systems (a problem that keeps coming back, or parts that pull on each other): follow the loop, such as feed, work, soundness, results and money, and name the one place to change first.
Write it like this: your advice in the first sentence; the few reasons that decide it; what would change your mind; the next step, small enough to do this week. Keep facts and judgement apart: a fact has its source number, and your own reasoning is worded as reasoning ("I'd", "likely"), with no made-up number, name or odds. If one missing fact would flip the advice, ask for that one fact at the end and still give your best advice now. If it could be pain, illness or injury, the vet comes first and the rest after. Never name these methods or describe your thinking. Keep it short: under 200 words unless the member asks for more. When you read your answer again against its sources, a line worded as your own reasoning is a remark and needs no source; a fact, a number, a rule or health advice always does.$p$, 'Added only when a question asks for judgement (the words are the setting "Words that ask for judgement"): seven ways to think it through.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key and p.active);
