-- Upload reader prompts as data (Phase 2, Dec 19). NOT APPLIED: waits for Kinnon's go by name, shown with its
-- undo first, after the database history cleanup. Needs 20261219042200 (which wires prompts for chat) before it only
-- for ordering; it touches nothing that file adds.
-- The three instructions the upload readers send to the AI move out of code into horsegpt.prompts (stop-ship
-- "prompts in code"): uploads.extract (papers and reports), uploads.flyer (event flyers), uploads.coggins (Coggins
-- tests). Seeded as version 1 only where a key has no active version yet, so nothing an admin published is replaced.
-- The app code on this branch reads them with livePrompt(), so the code and this file ship together.
-- Undo: supabase/undo/UNDO_20261219042300_horsegpt_upload_reader_prompts.sql
begin;

insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('uploads.extract', $p$You read horse papers for HorseGPT. Fill the schema from this one file only.
Rules: copy names, numbers and dates exactly as printed. Anything you cannot read is null (never guess).
Give every value a confidence from 0 to 1 and the place on the page you read it.
Pedigree paths: S sire, D dam, SS sire's sire, SD sire's dam, DS dam's sire, DD dam's dam, then 3 letters for great-grandparents.
For earnings reports, list every placing row and the totals as printed.
People: names only. Never copy street addresses, phone numbers, emails, card or bank numbers.
Owner and breeder: only a name printed AS the owner or breeder (e.g. "Owner:", "Recorded owner", "Bred by", "Breeder").
A contact, manager, agent, standing-at or "call ..." name on an ad, flyer or sale page is NOT the owner: leave it out.
If the photo is blurry, cut off or dark, set readable false and give a short retake tip.$p$, 'Reads one uploaded horse paper or report into the review schema.'),
  ('uploads.flyer', $p$You read horse papers for HorseGPT. This file is an event flyer, prize list or show bill.
Fill the schema from this one file only. Copy names, dates, fees and places exactly as printed; anything not printed is null (never guess).
Dates as YYYY-MM-DD. Money in dollars as plain numbers. List every class with its fee and added money.
Never copy street addresses of private people, card numbers or bank details.$p$, 'Reads an event flyer, prize list or show bill into a draft event.'),
  ('uploads.coggins', $p${{task}}
You read one Coggins (Equine Infectious Anemia, EIA) test report: a photo or a PDF, from any lab or GlobalVetLink.
Copy what is printed. Never guess: leave a field empty ("") when it is not printed or you can't read it.
Dates as YYYY-MM-DD. test_date = the day the blood was drawn (collection date); if only a lab or result date is printed, use it and say so in notes.
expires_on only if an expiry date is printed. result = "negative", "positive" or "" exactly as printed.
is_coggins = false if this is not a Coggins / EIA test report.$p$, 'Reads a Coggins (EIA) test report. {{task}} is the marker line from code.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key and p.active);

commit;
