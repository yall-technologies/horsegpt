-- Undo of 20261224_names_11_apart.sql: takes the added text and the three added functions out. Pages already parted stay parted.
begin;
do $do$
declare fn text;
begin
  foreach fn in array array['horsegpt_read.names_undo(text,text,text)', 'public.horsegpt_entity_maybe_same_decide(text,text,text,text,text,text,text)'] loop
    execute regexp_replace(pg_get_functiondef(fn::regprocedure), '/\*ap\*/.*?/\*ap-end\*/', '', 'g');
  end loop;
end $do$;
drop function horsegpt_read.names_apart(text, text, text, text), horsegpt_read.names_reach(text, text, text, text, text),
  horsegpt_read.names_own(text);
commit;
