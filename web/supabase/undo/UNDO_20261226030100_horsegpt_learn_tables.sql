-- Undo of 20261226030100_horsegpt_learn_tables.sql. Undo the later Learn files first and put the older web version back.
-- Courses, lessons, quizzes, patterns, videos and what was paid stay. What goes: notes, talk, reviews, handouts, programs, certificates, decks, cards, recall, habits, days, paths, path courses, credentials, assignments, live, live seats, reports.
delete from core.node_sources where home_table in ('learn_notes', 'learn_talk', 'learn_reviews', 'learn_handouts', 'learn_programs', 'learn_certificates', 'learn_decks', 'learn_cards', 'learn_recall', 'learn_habits', 'learn_days', 'learn_paths', 'learn_path_courses', 'learn_credentials', 'learn_assignments', 'learn_live', 'learn_live_seats', 'learn_reports');
drop table if exists horsegpt.learn_reports, horsegpt.learn_live_seats, horsegpt.learn_live, horsegpt.learn_assignments, horsegpt.learn_credentials, horsegpt.learn_path_courses, horsegpt.learn_paths, horsegpt.learn_days, horsegpt.learn_habits, horsegpt.learn_recall, horsegpt.learn_cards, horsegpt.learn_decks, horsegpt.learn_certificates, horsegpt.learn_programs, horsegpt.learn_handouts, horsegpt.learn_reviews, horsegpt.learn_talk, horsegpt.learn_notes;
alter table horsegpt.learn_courses drop column if exists told_at;
delete from horsegpt.academy_explainers where page_path is not null;
drop index if exists horsegpt.academy_explainers_page_title_uidx;
alter table horsegpt.academy_explainers drop column if exists page_path, drop column if exists about, drop column if exists steps, drop column if exists updated_at;
alter table horsegpt.academy_explainers alter column author_id set not null, alter column video_url set not null;
