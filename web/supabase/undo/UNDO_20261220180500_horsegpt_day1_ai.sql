-- Undo Day-1 AI assistants and pins.
drop table if exists horsegpt.user_ai_context;
drop table if exists horsegpt.user_shell_pins;
drop table if exists horsegpt.ai_assistants;
