-- Undo for 20261218000006_horsegpt_baseline_learn_starter (test copies only; on live it changed nothing).
delete from horsegpt.learn_quiz_questions where quiz_id in (select id from horsegpt.learn_quizzes where course_id is null or course_id in (select id from horsegpt.learn_courses where author_id is null and barn_id is null));
delete from horsegpt.learn_quizzes where course_id is null or course_id in (select id from horsegpt.learn_courses where author_id is null and barn_id is null);
delete from horsegpt.learn_lessons where course_id in (select id from horsegpt.learn_courses where author_id is null and barn_id is null);
delete from horsegpt.learn_courses where author_id is null and barn_id is null;
delete from horsegpt.learn_patterns where author_id is null and barn_id is null;
