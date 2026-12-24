begin;
drop function if exists public.horsegpt_spelling(text, text, real);
drop function if exists horsegpt_read.spelling_fix(text, text[], real);
notify pgrst, 'reload schema';
commit;
