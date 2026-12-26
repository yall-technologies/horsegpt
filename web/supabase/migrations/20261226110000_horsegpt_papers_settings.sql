-- Admin numbers, switches and the reading instructions for the papers apps.
-- Adds rows only. The form reader (paper_forms_reader_on) starts off: it needs a working AI and an answer test first.
-- Undo: supabase/undo/UNDO_20261226110000_horsegpt_papers_settings.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('upload_files_at_once', '6'::jsonb, false, false, 'How many files a member can add in one go.', 'integer', 1, 20, null, false, 'Files added at once', 'Uploads', 'files'),
  ('paper_page_size', '30'::jsonb, false, false, 'How many papers show before "Show more".', 'integer', 5, 100, null, false, 'Papers on a page', 'Uploads', 'papers'),
  ('paper_expiring_days', '30'::jsonb, false, false, 'A paper counts as running out soon this many days before its end date.', 'integer', 1, 180, null, false, 'Running out soon', 'Uploads', 'days'),
  ('paper_share_days', '7'::jsonb, false, false, 'How long a share lasts unless the member picks another time.', 'integer', 1, 30, null, false, 'A share lasts', 'Uploads', 'days'),
  ('paper_required_kinds', '"registration_certificate, coggins"'::jsonb, false, false, 'Papers every horse should have. A horse without one shows under Missing. Use the kind codes, with commas between.', 'text', null, null, 400, true, 'Papers every horse needs', 'Uploads', null),
  ('paper_storage_gb', '"free 5, starter 50, plus 200, pro 1000, max 2000, business 1000"'::jsonb, false, false, 'File storage for each plan, in GB. A plan that is not named has no limit.', 'text', null, null, 400, false, 'Storage by plan', 'Uploads', 'GB')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'uploads-documents', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('upload_files_at_once', 'paper_page_size', 'paper_expiring_days', 'paper_share_days', 'paper_required_kinds', 'paper_storage_gb')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('paper_reader_on', true, false, 'The AI reads papers members add. Off: files are kept and wait in line until it is on again.'),
  ('coggins_reader_on', true, false, 'A Coggins gets a second read for the result, lab and dates. Off: those lines stay blank for the member to type.'),
  ('paper_forms_reader_on', false, false, 'Vaccine records, health certificates, vet bills and membership cards get a second read with their own form. Off: the member types those lines.'),
  ('paper_links_on', true, false, 'Members can make a link that opens one paper without an account. Off: no new links, and old ones stop opening.')
on conflict (key) do nothing;

insert into horsegpt.prompts (key, version, body, active, notes)
select 'uploads.form', 1, $p${{task}}
You read one {{kind}} for a horse owner: a photo, or the printed text of a PDF.
Fill only these lines, one entry each:
{{fields}}
Copy what is printed. Never guess: leave a line out when it is not printed or you can't read it.
A line whose name ends in [] can have several entries, one for each item on the paper (for example each shot with its date).
Dates as YYYY-MM-DD. Money as plain digits, no signs. Never copy a card number, bank number, home address or phone.
quote = the exact words you read. confidence = 0 to 1.$p$, true, 'Second read of a paper with the list of lines its kind has (format_profiles).'
 where not exists (select 1 from horsegpt.prompts p where p.key = 'uploads.form');

-- The kinds that had no list of lines yet.
insert into horsegpt.format_profiles (record_type, name, fields) values
  ('health_certificate', 'Health certificate (CVI), any state', '[{"grp":"document","field":"document_type"},{"grp":"horse","field":"horse.registered_name"},{"grp":"dates","field":"care.test_date","label":"Date issued"},{"grp":"dates","field":"care.expires_on","label":"Good until"},{"grp":"care","field":"care.certificate_no","label":"Certificate number"},{"grp":"people","field":"care.vet_name","label":"Vet"}]'::jsonb)
on conflict (name) do nothing;
