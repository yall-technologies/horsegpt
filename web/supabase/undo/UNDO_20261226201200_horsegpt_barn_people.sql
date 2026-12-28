-- Undo of 20261226201200_horsegpt_barn_people.sql. Undo the later barn files first. People added by search stay on their team.
drop function if exists horsegpt.barn_kid_scores(uuid), horsegpt.barn_screen_read(text, date), horsegpt.barn_screen_pair(uuid, text, text), horsegpt.barn_screen_start(text), horsegpt.barn_sees_all_horses(uuid, uuid), horsegpt.barn_screen_mark(text),
  horsegpt.shift_swap_answer(uuid, text), horsegpt.shift_swap_ask(uuid, timestamptz, text), horsegpt.barn_take(uuid, boolean), horsegpt.barn_kiosk_clock(uuid, text), horsegpt.barn_pin_have(uuid), horsegpt.barn_pin_save(uuid, text), horsegpt.barn_pin_mark(uuid, text),
  horsegpt.barn_clock_in(uuid, text, numeric, numeric, text), horsegpt.feet_between(numeric, numeric, numeric, numeric), horsegpt.barn_code_show(uuid), horsegpt.barn_code_set(uuid, text),
  horsegpt.barn_member_add(uuid, uuid, text, text, boolean, boolean, boolean, text[]), horsegpt.barn_switch(text);
