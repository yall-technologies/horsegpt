-- Undo of 20261226030200_horsegpt_learn_teaching.sql. Undo the later Learn files first and put the older web version back.
drop trigger if exists learn_courses_told on horsegpt.learn_courses;
-- Who may open a file in Learn, as it was before handouts.
CREATE OR REPLACE FUNCTION horsegpt.learn_file_ok(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_lessons l where l.audio_path = p_name and horsegpt.learn_course_visible(l.course_id)
               and horsegpt.learn_lesson_open(l.id, l.course_id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name
               and (horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at)
                    or (v.hidden_at is null and horsegpt.learn_bought('video', v.id)))
               and horsegpt.learn_unlocked('video', v.id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name and v.author_id = (select auth.uid()))
    or exists (select 1 from horsegpt.learn_patterns p where p.file_path = p_name and p.file_shared
               and horsegpt.learn_item_visible(p.author_id, p.barn_id, p.status, p.hidden_at))
    or exists (select 1 from horsegpt.learn_voice_notes n where n.file_path = p_name and n.rider_id = (select auth.uid())
               and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)));
$function$;
drop function if exists horsegpt.learn_lesson_ok(uuid),
  horsegpt.learn_lesson_move(uuid, boolean),
  horsegpt.learn_question_edit(uuid, text, text[], integer, text),
  horsegpt.learn_handout_add(uuid, text, text),
  horsegpt.learn_handout_remove(uuid),
  horsegpt.learn_handouts_list(uuid),
  horsegpt.learn_program_items_ok(jsonb),
  horsegpt.learn_program_save(uuid, uuid, text, text, text, integer, jsonb),
  horsegpt.learn_program_remove(uuid),
  horsegpt.learn_programs_list(uuid),
  horsegpt.learn_program_load(uuid, uuid, date),
  horsegpt.learn_course_told(),
  horsegpt.learn_course_stats(uuid);
