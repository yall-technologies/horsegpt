-- DealPapers, the lists it works from: its numbers and switches as Admin settings, the contract library, and each state's horse liability sign. Adds tables and rows only.
-- Every contract here is a draft until an attorney has read it (attorney_ok_on is empty), and the app says so on the screen and on the page that prints.
-- Undo: supabase/undo/UNDO_20261227050000_horsegpt_legal_library.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('papers_advice_note', to_jsonb('This is not legal, tax or insurance advice. These papers are starting points. Have an attorney in your state read a paper before you count on it.'::text), false, false, 'The line shown on every DealPapers screen. Have the attorney read any change.', 'text', null, null, 600, false, 'Not legal advice line', 'DealPapers', null),
  ('papers_draft_note', to_jsonb('Draft wording. An attorney has not read this paper yet.'::text), false, false, 'Shown on a contract, and printed on it, until an attorney has read its wording.', 'text', null, null, 300, false, 'Draft wording line', 'DealPapers', null),
  ('papers_new_per_day', '30'::jsonb, false, false, 'How many papers one member can start a day.', 'integer', 1, 1000, null, false, 'New papers a day', 'DealPapers', 'papers'),
  ('papers_sends_per_day', '10'::jsonb, false, false, 'How many times a day one member can send a paper or a care plan, or change one the other side already has. Each one sends a notice.', 'integer', 1, 500, null, false, 'Papers sent a day', 'DealPapers', 'papers'),
  ('papers_remind_days', '30'::jsonb, false, false, 'How many days before a signed paper ends, or before the last day to give notice, both sides are reminded.', 'integer', 0, 365, null, false, 'Days before a paper ends to remind', 'DealPapers', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'legal-papers', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('papers_advice_note', 'papers_draft_note', 'papers_new_per_day', 'papers_sends_per_day', 'papers_remind_days')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('papers_library', true, false, 'Members can start a contract from the library and sign it with another member. Off keeps the papers already made.'),
  ('papers_care_plans', true, false, 'Members can write who takes each horse if something happens to them, and share it with that person.'),
  ('papers_state_signs', true, false, 'Shows each state''s horse liability law and prints its sign.')
on conflict (key) do nothing;

-- The assistant can start a contract as the member's own draft. It starts off, until its answer test passes.
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, always_on, ai_tools, description, words, pages) values
  ('papers_draft', 'legal-papers', 'safe_write', false, false, '{draft_contract}', 'Start a horse contract from the library as a private draft', '{contract,contracts,lease,agreement,"bill of sale",release,waiver,consignment,boarding,contrato,contratos,arrendamiento,acuerdo}', '{/deal-papers}')
on conflict (tool_key) do nothing;

create table if not exists horsegpt.legal_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{1,49}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  summary text not null check (char_length(btrim(summary)) between 1 and 200),
  kind text not null check (kind in ('contract', 'waiver', 'bill_of_sale')),
  -- needed: about one horse of the maker's. either: their horse, or words about somebody else's. none: no horse.
  horse text not null check (horse in ('needed', 'either', 'none')),
  maker_role text not null check (char_length(btrim(maker_role)) between 1 and 40),
  other_role text not null check (char_length(btrim(other_role)) between 1 and 40),
  fields jsonb not null check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) between 1 and 30),
  body text not null check (char_length(body) between 40 and 8000),
  sort_order integer not null default 100,
  enabled boolean not null default true,
  attorney_ok_on date,
  updated_at timestamptz not null default now()
);
comment on table horsegpt.legal_templates is 'The contract library. Admin data: change a row, never the code. A changed wording is a draft again until an attorney reads it.';
create table if not exists horsegpt.legal_notices (
  id uuid primary key default gen_random_uuid(),
  state text not null unique check (state ~ '^[A-Z]{2}$'),
  name text not null check (char_length(name) between 3 and 40),
  cite text check (char_length(cite) <= 200),
  source_url text check (source_url ~ '^https://[^ ]+$' and char_length(source_url) <= 500),
  sign_text text check (char_length(sign_text) between 10 and 3000),
  checked_on date,
  updated_at timestamptz not null default now(),
  check (sign_text is null or (checked_on is not null and source_url is not null))
);
comment on table horsegpt.legal_notices is 'Each state''s horse activity liability law and the wording of its sign. No wording is kept until somebody has read it on the page named here.';
alter table horsegpt.legal_templates enable row level security;
alter table horsegpt.legal_templates force row level security;
alter table horsegpt.legal_notices enable row level security;
alter table horsegpt.legal_notices force row level security;
create policy legal_templates_read on horsegpt.legal_templates for select to authenticated using ((enabled or (select horsegpt.is_admin())) and (select auth.uid()) is not null and (select horsegpt.is_member()));
create policy legal_notices_read on horsegpt.legal_notices for select to authenticated using ((select auth.uid()) is not null and (select horsegpt.is_member()));
revoke all on horsegpt.legal_templates, horsegpt.legal_notices from public, anon, authenticated;
grant select on horsegpt.legal_templates, horsegpt.legal_notices to authenticated;
grant select, insert, update, delete on horsegpt.legal_templates, horsegpt.legal_notices to service_role;

insert into horsegpt.legal_templates (key, name, summary, kind, horse, maker_role, other_role, fields, body, sort_order) values
  ('bill_of_sale', 'Bill of sale', 'Selling or buying a horse', 'bill_of_sale', 'needed', 'Seller', 'Buyer', '[{"key": "maker_name", "label": "Seller: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Buyer: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "price", "label": "Price", "type": "money", "required": true}, {"key": "sale_on", "label": "Date of sale", "type": "date", "required": true}, {"key": "paid", "label": "How and when it is paid", "type": "line", "required": true}, {"key": "liens", "label": "Money still owed on the horse, and to whom", "type": "line", "required": false}, {"key": "known", "label": "Health or behavior the seller knows about", "type": "long", "required": true}, {"key": "returns", "label": "Return or trial terms", "type": "long", "required": false}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the seller) sells {horse} to {other_name} (the buyer) for {price} on {sale_on}. Payment: {paid}.

The seller says they own the horse, have the right to sell it, and that nobody else has a claim on it except: {liens}.

The seller has told the buyer about: {known}.

The buyer has had the chance to look at the horse and to have a vet check it. Unless written here, the horse is sold as it is. Return or trial terms: {returns}.

The horse belongs to the buyer once the full price is paid. The seller then signs over the registration papers.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 10),
  ('horse_lease', 'Horse lease', 'Full or partial lease of a horse', 'contract', 'needed', 'Owner', 'Person leasing', '[{"key": "maker_name", "label": "Owner: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Person leasing: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "lease_kind", "label": "Full or partial lease", "type": "line", "required": true}, {"key": "price", "label": "Lease price", "type": "money", "required": true}, {"key": "paid", "label": "When it is paid", "type": "line", "required": true}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "notice_days", "label": "Days of notice to end it", "type": "number", "required": false, "hint": "A reminder comes before the last day to give notice."}, {"key": "use", "label": "What the horse may be used for", "type": "long", "required": true}, {"key": "place", "label": "Where the horse is kept", "type": "line", "required": true}, {"key": "costs", "label": "Who pays feed, farrier, vet and board", "type": "long", "required": true}, {"key": "insurance", "label": "Insurance, and who pays for it", "type": "line", "required": false}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the owner) leases {horse} to {other_name}. Kind of lease: {lease_kind}. It starts on {starts} and ends on {ends}. The price is {price}, paid: {paid}.

The horse may be used for: {use}. The horse is kept at: {place}, and doesn''t move without the owner''s yes.

Costs: {costs}. Insurance: {insurance}.

The horse stays the owner''s property. The person leasing gives it good daily care, calls a vet right away when it is sick or hurt, and tells the owner the same day. Either side can end the lease with {notice_days} days of written notice.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 20),
  ('boarding', 'Boarding agreement', 'A horse kept at a barn', 'contract', 'either', 'Barn', 'Horse owner', '[{"key": "maker_name", "label": "Barn: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Horse owner: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "price", "label": "Board each month", "type": "money", "required": true}, {"key": "due", "label": "Day of the month it is due", "type": "line", "required": true}, {"key": "services", "label": "What board includes", "type": "long", "required": true}, {"key": "extras", "label": "What costs extra", "type": "long", "required": false}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "notice_days", "label": "Days of notice to end it", "type": "number", "required": false, "hint": "A reminder comes before the last day to give notice."}, {"key": "vet", "label": "Who to call, and how much care is allowed if the owner can''t be reached", "type": "long", "required": true}, {"key": "late", "label": "What happens when board is late", "type": "long", "required": false}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the barn) boards {horse} for {other_name} (the owner), starting {starts} and ending {ends}. Board is {price} a month, due: {due}.

Board includes: {services}. These cost extra: {extras}.

The owner keeps vaccines, Coggins test, worming and hoof care current. In an emergency: {vet}.

Late board: {late}. Either side can end this agreement with {notice_days} days of written notice.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 30),
  ('training', 'Training agreement', 'A horse sent to a trainer', 'contract', 'either', 'Trainer', 'Horse owner', '[{"key": "maker_name", "label": "Trainer: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Horse owner: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "price", "label": "Training each month", "type": "money", "required": true}, {"key": "goals", "label": "What the training is for", "type": "long", "required": true}, {"key": "services", "label": "What the price includes", "type": "long", "required": true}, {"key": "extras", "label": "What costs extra", "type": "long", "required": false}, {"key": "showing", "label": "Shows, prize money and commissions", "type": "long", "required": false}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "notice_days", "label": "Days of notice to end it", "type": "number", "required": false, "hint": "A reminder comes before the last day to give notice."}, {"key": "vet", "label": "Who to call, and how much care is allowed if the owner can''t be reached", "type": "long", "required": true}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the trainer) trains {horse} for {other_name} (the owner), starting {starts} and ending {ends}. The price is {price} a month.

Goals: {goals}. The trainer doesn''t promise a result.

The price includes: {services}. These cost extra: {extras}. Shows, prize money and commissions: {showing}.

In an emergency: {vet}. Either side can end this agreement with {notice_days} days of written notice.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 40),
  ('consignment', 'Consignment agreement', 'Selling a horse for its owner', 'contract', 'either', 'Owner', 'Agent', '[{"key": "maker_name", "label": "Owner: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Agent: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "ask", "label": "Asking price", "type": "money", "required": true}, {"key": "low", "label": "Lowest price the owner will take", "type": "money", "required": true}, {"key": "fee", "label": "The agent''s commission", "type": "line", "required": true}, {"key": "costs", "label": "Who pays board, care and advertising", "type": "long", "required": true}, {"key": "payout", "label": "When the owner is paid after a sale", "type": "line", "required": true}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "notice_days", "label": "Days of notice to end it", "type": "number", "required": false, "hint": "A reminder comes before the last day to give notice."}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the owner) asks {other_name} (the agent) to sell {horse} from {starts} to {ends}. The asking price is {ask}. The agent doesn''t sell for less than {low} without the owner''s written yes.

Commission: {fee}. The agent tells the owner the full price paid and about any other money they get from the sale.

Costs: {costs}. The owner is paid: {payout}. The horse stays the owner''s property until it is sold and paid for. Either side can end this agreement with {notice_days} days of written notice.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 50),
  ('release', 'Liability release', 'Riding, handling or visiting', 'waiver', 'none', 'Barn or host', 'Rider or visitor', '[{"key": "maker_name", "label": "Barn or host: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Rider or visitor: full legal name", "type": "line", "required": true}, {"key": "activity", "label": "What the person will be doing", "type": "long", "required": true}, {"key": "place", "label": "Where", "type": "line", "required": true}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "contact", "label": "Emergency contact", "type": "line", "required": false}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{other_name} will take part in: {activity}, at {place}, hosted by {maker_name}, from {starts} to {ends}.

Horses can kick, bite, bolt, buck, stumble or fall without warning. People get hurt and can die, even when everyone is careful. {other_name} understands this and chooses to take part.

As far as the law of {state} allows, {other_name} gives up the right to make a claim against {maker_name} for harm that comes from these ordinary risks. This doesn''t cover harm done on purpose or by gross carelessness.

Emergency contact: {contact}.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 60),
  ('co_ownership', 'Co-ownership agreement', 'Owning a horse together', 'contract', 'needed', 'First owner', 'Second owner', '[{"key": "maker_name", "label": "First owner: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Second owner: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "shares", "label": "Each owner''s share", "type": "line", "required": true}, {"key": "costs", "label": "How costs are split", "type": "long", "required": true}, {"key": "money", "label": "How prize, breeding and sale money is split", "type": "long", "required": true}, {"key": "decisions", "label": "Who decides about care, training and selling", "type": "long", "required": true}, {"key": "leaving", "label": "What happens when one owner wants out", "type": "long", "required": true}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} and {other_name} own {horse} together from {starts}. Shares: {shares}.

Costs: {costs}. Money the horse earns: {money}.

Decisions: {decisions}. Neither owner sells, leases or borrows against the horse without the other''s written yes.

When one owner wants out: {leaving}.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 70),
  ('grazing_lease', 'Pasture or hay land lease', 'Renting land for grazing or hay', 'contract', 'none', 'Landowner', 'Person leasing', '[{"key": "maker_name", "label": "Landowner: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Person leasing: full legal name", "type": "line", "required": true}, {"key": "land", "label": "The land, and how many acres", "type": "long", "required": true}, {"key": "use", "label": "What it may be used for, and how many head", "type": "long", "required": true}, {"key": "price", "label": "Rent", "type": "money", "required": true}, {"key": "paid", "label": "When rent is paid", "type": "line", "required": true}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "notice_days", "label": "Days of notice to end it", "type": "number", "required": false, "hint": "A reminder comes before the last day to give notice."}, {"key": "upkeep", "label": "Who looks after fences, water and weeds", "type": "long", "required": true}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the landowner) leases this land to {other_name}: {land}. The lease starts on {starts} and ends on {ends}. It may be used for: {use}.

Rent is {price}, paid: {paid}. Fences, water and weeds: {upkeep}.

The landowner may come on the land to look at it after telling the person leasing. Either side can end the lease with {notice_days} days of written notice.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 80),
  ('working_student', 'Working student agreement', 'Work traded for lessons, board or housing', 'contract', 'none', 'Barn', 'Working student', '[{"key": "maker_name", "label": "Barn: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Working student: full legal name", "type": "line", "required": true}, {"key": "work", "label": "The work, and hours each week", "type": "long", "required": true}, {"key": "gets", "label": "What the student gets: pay, lessons, board, housing", "type": "long", "required": true}, {"key": "days_off", "label": "Days off", "type": "line", "required": false}, {"key": "starts", "label": "Starts on", "type": "date", "required": true}, {"key": "ends", "label": "Ends on", "type": "date", "required": false}, {"key": "notice_days", "label": "Days of notice to end it", "type": "number", "required": false, "hint": "A reminder comes before the last day to give notice."}, {"key": "safety", "label": "Safety rules and who to report to", "type": "long", "required": true}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} (the barn) and {other_name} (the working student) agree on this from {starts} to {ends}.

The work: {work}. The student gets: {gets}. Days off: {days_off}.

Safety: {safety}. Wage and hour laws still apply, and nothing here gives them up. Either side can end this agreement with {notice_days} days of written notice.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 90),
  ('adoption', 'Adoption agreement', 'Placing a horse in a new home', 'contract', 'needed', 'Rescue or owner', 'Adopter', '[{"key": "maker_name", "label": "Rescue or owner: full legal name", "type": "line", "required": true}, {"key": "other_name", "label": "Adopter: full legal name", "type": "line", "required": true}, {"key": "horse", "label": "The horse", "type": "long", "required": true, "hint": "Name, age, color, breed, sex and registration number."}, {"key": "price", "label": "Adoption fee", "type": "money", "required": true}, {"key": "adopt_on", "label": "Adoption date", "type": "date", "required": true}, {"key": "place", "label": "Where the horse will live", "type": "line", "required": true}, {"key": "care", "label": "Care the adopter promises", "type": "long", "required": true}, {"key": "checks", "label": "Visits or updates", "type": "long", "required": false}, {"key": "returns", "label": "What happens if it doesn''t work out", "type": "long", "required": true}, {"key": "state", "label": "State whose law applies", "type": "state", "required": true}, {"key": "extra", "label": "Anything else you both agreed", "type": "long", "required": false}]', '{maker_name} places {horse} with {other_name} (the adopter) on {adopt_on}. The adoption fee is {price}. The horse will live at: {place}.

The adopter promises: {care}. Visits or updates: {checks}.

The adopter doesn''t sell, give away or send the horse to auction or slaughter. If it doesn''t work out: {returns}.

The law of {state} applies. This is the whole agreement, and a change counts only when both sides sign it.

Also agreed: {extra}.', 100)
on conflict (key) do nothing;
insert into horsegpt.legal_notices (state, name, cite, source_url, sign_text, checked_on) values
  ('AL', 'Alabama', 'Ala. Code § 6-5-337', 'https://www.animallaw.info/statute/al-equine-immunity-those-involved-equine-activities', null, null),
  ('AK', 'Alaska', 'Alaska Stat. §§ 09.65.145, 09.65.290', 'https://www.animallaw.info/statute/ak-equine-equine-activity-liability-statute', null, null),
  ('AZ', 'Arizona', 'Ariz. Rev. Stat. § 12-553', 'https://www.animallaw.info/statute/az-equine-activity-liability-statute', null, null),
  ('AR', 'Arkansas', 'Ark. Code §§ 16-120-201 to -202', 'https://www.animallaw.info/statute/ar-equine-equine-activity-liability', null, null),
  ('CA', 'California', null, null, null, null),
  ('CO', 'Colorado', 'Colo. Rev. Stat. § 13-21-119', 'https://www.animallaw.info/statute/co-equine-activity-liability-statute-article-21-damages', null, null),
  ('CT', 'Connecticut', 'Conn. Gen. Stat. § 52-557p', 'https://www.animallaw.info/statute/ct-equine-activity-liability-statute-chapter-925-statutory-rights-action-and-defenses', null, null),
  ('DE', 'Delaware', '10 Del. C. § 8140', 'https://www.animallaw.info/statute/de-equine-activity-liability-%C2%A7-8140-chapter-81-personal-actions', null, null),
  ('FL', 'Florida', 'Fla. Stat. §§ 773.01-773.06', 'https://www.animallaw.info/statute/fl-equine-activity-liability-statute-chapter-773-equine-activities', null, null),
  ('GA', 'Georgia', 'Ga. Code §§ 4-12-1 to -7', 'https://www.animallaw.info/statute/ga-equine-liability-act-chapter-12-injuries-equine-or-llama-activities', null, null),
  ('HI', 'Hawaii', 'Haw. Rev. Stat. §§ 663B-1, -2', 'https://www.animallaw.info/statute/hi-equine-activity-liability-statute', null, null),
  ('ID', 'Idaho', 'Idaho Code §§ 6-1801 to -1802', 'https://www.animallaw.info/statute/id-equine-activity-liability-chapter-18-equine-activities-immunity-act', null, null),
  ('IL', 'Illinois', '745 ILCS 47/', 'https://www.animallaw.info/statute/il-equine-liability-act-equine-activity-liability-act', null, null),
  ('IN', 'Indiana', 'Ind. Code §§ 34-31-5-1 to -5', 'https://www.animallaw.info/statute/equine-activity-statute-chapter-5-equine-activities', null, null),
  ('IA', 'Iowa', 'Iowa Code ch. 673', 'https://www.animallaw.info/statute/ia-equine-activity-liability-statute-chapter-673-domesticated-animal-activities', null, null),
  ('KS', 'Kansas', 'Kan. Stat. §§ 60-4001 to -4004', 'https://www.animallaw.info/statute/ks-equine-activity-liability-article-40-assumption-risk-domestic-animal-activity', null, null),
  ('KY', 'Kentucky', 'Ky. Rev. Stat. §§ 247.401-247.4029', 'https://www.animallaw.info/statute/ky-equine-activity-liability-statute-chapter-247-promotion-agriculture-and-horticulture-farm', null, null),
  ('LA', 'Louisiana', 'La. R.S. 9:2795.3', 'https://www.animallaw.info/statute/la-equine-activity-liability-%C2%A7-27951-limitation-liability-farm-animal-activity-sponsor-or', null, null),
  ('ME', 'Maine', '7 M.R.S. §§ 4101-4104-A', 'https://www.animallaw.info/statute/me-equine-liability-chapter-743-equine-activities', null, null),
  ('MD', 'Maryland', null, null, null, null),
  ('MA', 'Massachusetts', 'Mass. Gen. Laws ch. 128, § 2D', 'https://www.animallaw.info/statute/ma-equine-activity-liability-statute-chapter-128-agriculture', null, null),
  ('MI', 'Michigan', 'Mich. Comp. Laws §§ 691.1661-.1667', 'https://www.animallaw.info/statute/mi-equine-liability-chapter-691-judiciary-equine-activity-liability-act', null, null),
  ('MN', 'Minnesota', 'Minn. Stat. § 604A.12', 'https://www.animallaw.info/statute/mn-equine-activity-liability-604a12-livestock-activities-immunity-liability', null, null),
  ('MS', 'Mississippi', 'Miss. Code §§ 95-11-1 to -7', 'https://www.animallaw.info/statute/ms-equine-activity-liability-chapter-11-liability-exemption-livestock-shows-and-equine', null, null),
  ('MO', 'Missouri', 'Mo. Rev. Stat. § 537.325', 'https://www.animallaw.info/statute/mo-equine-activity-liability-537325-definitions-liability-equine-or-livestock-activities', null, null),
  ('MT', 'Montana', 'Mont. Code §§ 27-1-725 to -728', 'https://www.animallaw.info/statute/mt-equine-activity-liability-chapter-1-availability-remedies-liability', null, null),
  ('NE', 'Nebraska', 'Neb. Rev. Stat. §§ 25-21,249 to -21,253', 'https://www.animallaw.info/statute/ne-equine-activity-liability-article-21-actions-and-proceedings-particular-cases-ee-equine', null, null),
  ('NV', 'Nevada', 'Nev. Rev. Stat. § 41.519', 'https://www.animallaw.info/statute/nv-equine-activity-limitations-liability-duties-participant-equine-activity-exceptions', null, null),
  ('NH', 'New Hampshire', 'N.H. Rev. Stat. § 508:19', 'https://www.animallaw.info/statute/nh-equine-activity-liability-chapter-508-limitation-actions', null, null),
  ('NJ', 'New Jersey', 'N.J. Stat. §§ 5:15-1 et seq. (sign: 5:15-10)', 'https://www.animallaw.info/statute/nj-equine-activity-liability-chapter-15-equestrian-activities', null, null),
  ('NM', 'New Mexico', 'N.M. Stat. §§ 42-13-1 to -5', 'https://www.animallaw.info/statute/nm-equine-activity-liability-article-13-equine-liability', null, null),
  ('NY', 'New York', 'N.Y. Gen. Oblig. Law §§ 18-301 to -303', 'https://www.animallaw.info/statute/ny-equine-activity-article18-b-safety-agricultural-tourism', null, null),
  ('NC', 'North Carolina', 'N.C. Gen. Stat. §§ 99E-1 to -9', 'https://www.animallaw.info/statute/nc-equine-activity-liability-article-1-equine-activity-liability', null, null),
  ('ND', 'North Dakota', 'N.D. Cent. Code ch. 53-10', 'https://www.animallaw.info/statute/nd-equine-activity-chapter-53-10-equine-activity-sponsor-or-professional', null, null),
  ('OH', 'Ohio', 'Ohio Rev. Code § 2305.321', 'https://www.animallaw.info/statute/oh-equine-liability-act-chapter-2305-jurisdiction-limitation-actions-miscellaneous', null, null),
  ('OK', 'Oklahoma', 'Okla. Stat. tit. 76, §§ 50.1-50.4', 'https://www.animallaw.info/statute/ok-equine-activity-liability-title-76-torts-livestock-activities-liability-limitation-act', null, null),
  ('OR', 'Oregon', 'Or. Rev. Stat. §§ 30.687-30.697', 'https://www.animallaw.info/statute/or-equine-liability-act-chapter-30-actions-and-suits-particular-cases-actions-arising-out', null, null),
  ('PA', 'Pennsylvania', '4 P.S. §§ 601-606', 'https://www.legis.state.pa.us/WU01/LI/LI/US/HTM/2005/0/0093..HTM', 'You assume the risk of equine activities pursuant to Pennsylvania law.', '2026-12-27'),
  ('RI', 'Rhode Island', 'R.I. Gen. Laws §§ 4-21-1 to -4', 'https://www.animallaw.info/statute/ri-equine-activity-liability-chapter-21-exemption-liability-arising-equine-activities', null, null),
  ('SC', 'South Carolina', 'S.C. Code §§ 47-9-710 to -730', 'https://www.animallaw.info/statute/sc-equine-activity-liability-article-7-equine-liability-immunity', null, null),
  ('SD', 'South Dakota', 'S.D. Codified Laws ch. 42-11', 'https://www.animallaw.info/statute/sd-equine-activity-liability-chapter-42-11-equine-activities', null, null),
  ('TN', 'Tennessee', 'Tenn. Code §§ 44-20-101 to -105', 'https://www.animallaw.info/statute/tn-equine-activity-liability-chapter-20-equine-activities-liability', null, null),
  ('TX', 'Texas', 'Tex. Civ. Prac. & Rem. Code § 87.005', 'https://law.onecle.com/texas/civil/87.005.html', null, null),
  ('UT', 'Utah', 'Utah Code § 78B-4-203', 'https://www.animallaw.info/statute/ut-equine-activity-liability-part-2-limitations-liability-equine-and-livestock-activities', null, null),
  ('VT', 'Vermont', '12 V.S.A. § 1039', 'https://www.animallaw.info/statute/vt-equine-%C2%A7-1039-equine-activities-acceptance-inherent-risks', null, null),
  ('VA', 'Virginia', 'Va. Code §§ 3.2-6200 et seq.', 'https://www.animallaw.info/statute/va-equine-chapter-62-equine-activity-liabilitychapter-63-ox-activity-liability', null, null),
  ('WA', 'Washington', 'Wash. Rev. Code §§ 4.24.530-.540', 'https://www.animallaw.info/statute/wa-equine-activity-liability-chapter-424-special-rights-action-and-special-immunities', null, null),
  ('WV', 'West Virginia', 'W. Va. Code §§ 20-4-1 to -7', 'https://www.animallaw.info/statute/wv-equine-activity-liability-article-4-equestrian-activities-responsibility-act', null, null),
  ('WI', 'Wisconsin', 'Wis. Stat. § 895.481', 'https://www.animallaw.info/statute/wi-equine-activity-liability-895481-civil-liability-exemption-equine-activities', null, null),
  ('WY', 'Wyoming', 'Wyo. Stat. §§ 1-1-122 to -123', 'https://www.animallaw.info/statute/wy-equine-activity-liability-chapter-1-general-provisions-civil-actions', null, null)
on conflict (state) do nothing;

-- ---------- Admin ----------
-- New wording is a draft again, unless the same save says when an attorney read it.
create or replace function horsegpt.admin_legal_template(p_key text, p jsonb, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_old horsegpt.legal_templates%rowtype; v_body text := btrim(coalesce(p ->> 'body', '')); v_key text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change the library' using errcode = '42501'; end if;
  select * into v_old from horsegpt.legal_templates where key = p_key for update;
  if v_old.key is null then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
  if (nullif(p ->> 'attorney_ok_on', ''))::date > current_date + 1 then raise exception 'HG_BAD_DATE: Day an attorney read this wording' using errcode = '22023'; end if;
  -- every blank in the wording must be one the form asks for, or it would print as a hole
  for v_key in select m[1] from regexp_matches(v_body, '\{([^{}]*)\}', 'g') m loop
    if not exists (select 1 from jsonb_array_elements(v_old.fields) f where f ->> 'key' = v_key) then raise exception 'HG_BAD_BLANK: %', v_key using errcode = '22023'; end if;
  end loop;
  update horsegpt.legal_templates set name = btrim(p ->> 'name'), summary = btrim(p ->> 'summary'), body = v_body, enabled = coalesce((p ->> 'enabled')::boolean, false),
    attorney_ok_on = case when nullif(p ->> 'attorney_ok_on', '') is null then null
                          when v_body <> v_old.body and (p ->> 'attorney_ok_on')::date is not distinct from v_old.attorney_ok_on then null
                          else (p ->> 'attorney_ok_on')::date end, updated_at = now() where key = p_key;
  perform horsegpt.audit_write('papers.template', 'legal_template', p_key, to_jsonb(v_old), (select to_jsonb(t) from horsegpt.legal_templates t where t.key = p_key), p_reason);
end $$;
create or replace function horsegpt.admin_legal_notice(p_state text, p jsonb, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_text text := nullif(btrim(coalesce(p ->> 'sign_text', '')), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change the state signs' using errcode = '42501'; end if;
  select to_jsonb(n) into v_old from horsegpt.legal_notices n where n.state = p_state for update;
  if v_old is null then raise exception 'HG_NOT_FOUND: state' using errcode = '22023'; end if;
  if v_text is not null and (nullif(p ->> 'checked_on', '') is null or nullif(btrim(p ->> 'source_url'), '') is null) then raise exception 'HG_NEEDS_SOURCE: say where and when the wording was read' using errcode = '22023'; end if;
  if v_text is not null and (p ->> 'checked_on')::date > current_date + 1 then raise exception 'HG_BAD_DATE: Day it was read' using errcode = '22023'; end if;
  update horsegpt.legal_notices set cite = nullif(btrim(p ->> 'cite'), ''), source_url = nullif(btrim(p ->> 'source_url'), ''), sign_text = v_text,
    checked_on = case when v_text is not null then (p ->> 'checked_on')::date end, updated_at = now() where state = p_state;
  perform horsegpt.audit_write('papers.state_sign', 'legal_notice', p_state, v_old, (select to_jsonb(n) from horsegpt.legal_notices n where n.state = p_state), p_reason);
end $$;
revoke all on function horsegpt.admin_legal_template(text, jsonb, text), horsegpt.admin_legal_notice(text, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_legal_template(text, jsonb, text), horsegpt.admin_legal_notice(text, jsonb, text) to authenticated, service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('legal_templates', 'id', '{id}', 'document_artifact', 'legal_template', null, 'name', null, 'belongs_to', true, true, 'One contract in the library, made a node when first looked up'),
  ('legal_notices', 'id', '{id}', 'document_artifact', 'legal_notice', null, 'name', null, 'belongs_to', true, true, 'One state''s horse liability law and sign, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger legal_templates_node after delete on horsegpt.legal_templates for each row execute function core.sync_node_trigger();
create trigger legal_notices_node after delete on horsegpt.legal_notices for each row execute function core.sync_node_trigger();
