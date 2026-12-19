-- Undo for 20261219042300_horsegpt_upload_reader_prompts.sql. Removes only the prompt versions it seeded (rows with
-- its exact notes and no later edits). Prompts an admin published afterwards stay.
begin;
delete from horsegpt.prompts p
 where p.key in ('uploads.extract', 'uploads.flyer', 'uploads.coggins')
   and p.created_by is null
   and p.notes in (
     'Reads one uploaded horse paper or report into the review schema.',
     'Reads an event flyer, prize list or show bill into a draft event.',
     'Reads a Coggins (EIA) test report. {{task}} is the marker line from code.');
commit;
