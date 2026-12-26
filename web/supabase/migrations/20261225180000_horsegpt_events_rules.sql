-- Every number, list and switch the Events and Entries app goes by, as Admin settings at their starting values. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225180000_horsegpt_events_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('events_shown', '60'::jsonb, false, false, 'How many events the finder shows before "Show more".', 'integer', 10, 500, null, false, 'Events shown at first', 'Events and entries', 'events'),
  ('events_distance_miles', '250'::jsonb, false, false, 'The distance the finder starts with when a member taps Near me. They can change it.', 'integer', 10, 3000, null, false, 'Distance to start with', 'Events and entries', 'miles'),
  ('events_here_meters', '400'::jsonb, false, false, 'How near a show a phone has to be before the page asks "Are you competing here?". The phone is only asked when the member taps.', 'integer', 50, 10000, null, false, 'How close counts as being there', 'Events and entries', 'meters'),
  ('events_big_money_dollars', '1000'::jsonb, false, false, 'Events with at least this much added money show under Big added money.', 'integer', 1, 1000000, null, false, 'Added money that counts as big', 'Events and entries', 'dollars'),
  ('events_closing_soon_hours', '72'::jsonb, false, false, 'How long before entries close an event counts as closing soon and its followers are told.', 'integer', 1, 720, null, false, 'Hours before closing: first notice', 'Events and entries', 'hours'),
  ('events_last_call_hours', '24'::jsonb, false, false, 'How long before entries close the last call goes out.', 'integer', 1, 240, null, false, 'Hours before closing: last call', 'Events and entries', 'hours'),
  ('events_pull_hours', '24'::jsonb, false, false, 'How often the events of each source are read again.', 'integer', 1, 720, null, false, 'Hours between reads of a source', 'Events and entries', 'hours'),
  ('events_pull_max', '1000'::jsonb, false, false, 'The most events one read of a source can bring in.', 'integer', 1, 5000, null, false, 'Events taken in one read', 'Events and entries', 'events'),
  ('events_places_per_read', '10'::jsonb, false, false, 'How many towns are looked up on the map each time a source is read, so distance works. The rest wait for the next read.', 'integer', 0, 100, null, false, 'Towns looked up in one read', 'Events and entries', 'towns'),
  ('events_quiet_days', '21'::jsonb, false, false, 'An event its source has not listed for this many days shows "Check with the office: the source stopped listing it".', 'integer', 1, 365, null, false, 'Days until a listing is flagged as gone', 'Events and entries', 'days'),
  ('event_copy_match', '80'::jsonb, false, false, 'How alike two event names must be, on close dates in the same state, before they are offered as one event.', 'integer', 50, 100, null, false, 'Match that counts as the same event', 'Events and entries', 'percent'),
  ('event_copy_days', '3'::jsonb, false, false, 'How many days apart two listings of the same event can start.', 'integer', 0, 30, null, false, 'Days apart for the same event', 'Events and entries', 'days'),
  ('event_edits_per_day', '20'::jsonb, false, false, 'How many corrections to events one member can send a day.', 'integer', 1, 1000, null, false, 'Corrections a day', 'Events and entries', 'corrections'),
  ('event_edit_confirms', '2'::jsonb, false, false, 'A correction to an event nobody runs here goes in once this many other members agree. Staff and the events own office can take it at once.', 'integer', 1, 50, null, false, 'Members needed to agree a correction', 'Events and entries', 'members'),
  ('event_questions_per_day', '20'::jsonb, false, false, 'How many questions one member can ask event offices a day.', 'integer', 1, 1000, null, false, 'Questions a day', 'Events and entries', 'questions'),
  ('event_invites_per_day', '100'::jsonb, false, false, 'How many members one member can invite to events a day.', 'integer', 1, 5000, null, false, 'Invites to events a day', 'Events and entries', 'invites'),
  ('event_reviews_per_day', '10'::jsonb, false, false, 'How many arena reviews one member can write a day.', 'integer', 1, 500, null, false, 'Arena reviews a day', 'Events and entries', 'reviews'),
  ('event_reviews_min_entries', '1'::jsonb, false, false, 'How many entries at an arena a member needs before reviewing it. 0 lets anyone review.', 'integer', 0, 50, null, false, 'Entries needed to review an arena', 'Events and entries', 'entries'),
  ('event_waitlist_hours', '24'::jsonb, false, false, 'How long a member on a waiting list has to take a spot that opened before it goes to the next one.', 'integer', 1, 240, null, false, 'Hours to take an open spot', 'Events and entries', 'hours'),
  ('event_enter_many_max', '20'::jsonb, false, false, 'How many entries one member can send together.', 'integer', 1, 100, null, false, 'Entries sent at once', 'Events and entries', 'entries'),
  ('event_run_seconds', '90'::jsonb, false, false, 'Used to guess when a rider is up, until the class has run enough for its own pace.', 'integer', 10, 1800, null, false, 'Seconds for one run', 'Events and entries', 'seconds'),
  ('event_up_next_riders', '5'::jsonb, false, false, 'When this many riders are left ahead of you, the page and your alerts say get ready.', 'integer', 1, 50, null, false, 'Riders ahead for "get ready"', 'Events and entries', 'riders'),
  ('outside_entries_per_day', '100'::jsonb, false, false, 'How many entries made somewhere else one member can write down a day.', 'integer', 1, 1000, null, false, 'Own entry notes a day', 'Events and entries', 'entries'),
  ('event_alerts_batch', '500'::jsonb, false, false, 'The most event notices the timed job sends each time it runs.', 'integer', 1, 10000, null, false, 'Event notices sent each time', 'Events and entries', 'notices'),
  ('event_digest_weekday', '0'::jsonb, false, false, 'The day the weekly list of matching events goes out. 0 is Sunday, 6 is Saturday.', 'integer', 0, 6, null, false, 'Day of the weekly list', 'Events and entries', 'day'),
  ('event_disciplines', to_jsonb('Barrel racing; Pole bending; Breakaway roping; Team roping; Tie-down roping; Steer wrestling; Saddle bronc; Bareback; Bull riding; Goat tying; Cutting; Reining; Cow horse; Ranch riding; Ranch sorting; Western pleasure; Halter; Hunter jumper; Dressage; Eventing; Trail; Racing'::text), false, false, 'The disciplines members can filter events by. Separate them with semicolons.', 'text', null, null, 4000, false, 'Disciplines to pick from', 'Events and entries', null),
  ('event_blocked_words', to_jsonb('not real; test event; test show; demo event; sample event; asdf; lorem ipsum'::text), false, false, 'An event with one of these in its name stays hidden from members until the name is fixed or staff show it. Separate them with semicolons.', 'text', null, null, 2000, false, 'Words that mark a made-up event', 'Events and entries', null),
  ('event_volunteer_words', to_jsonb('Thank you for giving your time.'::text), false, false, 'The line printed on a members volunteer record.', 'text', null, null, 300, false, 'Words on the volunteer record', 'Events and entries', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'events-entries', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('events_shown', 'events_distance_miles', 'events_here_meters', 'events_big_money_dollars', 'events_closing_soon_hours', 'events_last_call_hours', 'events_pull_hours', 'events_pull_max', 'events_places_per_read', 'events_quiet_days', 'event_copy_match', 'event_copy_days', 'event_edits_per_day', 'event_edit_confirms', 'event_questions_per_day', 'event_invites_per_day', 'event_reviews_per_day', 'event_reviews_min_entries', 'event_waitlist_hours', 'event_enter_many_max', 'event_run_seconds', 'event_up_next_riders', 'outside_entries_per_day', 'event_alerts_batch', 'event_digest_weekday', 'event_disciplines', 'event_blocked_words', 'event_volunteer_words')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('events_outside_on', true, false, 'Shows events from sources we read, each with its source named. Off hides them all; events posted here stay.'),
  ('events_outside_pull', false, false, 'Reads the sources again on schedule. Off until the results database has the function that hands the events over.'),
  ('event_alerts', false, false, 'Sends event notices: new matches, entries opening, closing soon and the weekly list. Off until the timed job runs on the live site.'),
  ('event_waitlist', true, false, 'A full class takes a waiting list, and a spot that opens goes to the first in line.'),
  ('event_member_edits', true, false, 'Members can send corrections to events.'),
  ('event_questions', true, false, 'Members can ask the events office a question everyone can read.'),
  ('event_reviews', true, false, 'Members who entered at an arena can review it.'),
  ('event_going_names', true, false, 'Shows members which people they follow are going, unless the person turned that off for the event.'),
  ('event_minors_going', false, false, 'Also shows members under 18 in who is going. A linked parent always sees their own child.')
on conflict (key) do nothing;
