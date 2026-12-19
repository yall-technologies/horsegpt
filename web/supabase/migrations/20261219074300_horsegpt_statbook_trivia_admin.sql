-- StatBook Admin Studio games panel: Phase 3 Track C, W51. Admins add a day's trivia question from a published result
-- (the answer stays hidden from members until they answer, as in 20261219073400). Logged like every Studio change.
-- Additive. Undo: undo/UNDO_20261219074300_horsegpt_statbook_trivia_admin.sql. Touches only horsegpt.

create function horsegpt.admin_add_trivia(p_asked_on date, p_question text, p_choices text[], p_answer int, p_source text,
                                          p_reason text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can add trivia' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023'; end if;
  if p_answer is null or p_answer < 1 or p_answer > coalesce(cardinality(p_choices), 0) then
    raise exception 'HG_BAD_VALUE: the right answer must be one of the choices' using errcode = '22023';
  end if;
  insert into horsegpt.trivia_questions (asked_on, question, choices, answer_index, source_ref)
  values (coalesce(p_asked_on, current_date), btrim(p_question), p_choices, p_answer - 1, btrim(p_source)) returning id into v_id;
  perform horsegpt.audit_write('results.trivia_add', 'trivia_question', v_id::text, null,
                               jsonb_build_object('asked_on', p_asked_on, 'question', p_question), p_reason);
  return v_id;
end $$;
alter function horsegpt.admin_add_trivia(date, text, text[], int, text, text) owner to postgres;
revoke all on function horsegpt.admin_add_trivia(date, text, text[], int, text, text) from public, anon;
grant execute on function horsegpt.admin_add_trivia(date, text, text[], int, text, text) to authenticated, service_role;
