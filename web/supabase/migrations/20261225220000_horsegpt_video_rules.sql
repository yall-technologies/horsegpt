-- Every number, list, instruction and switch the video app goes by, as Admin settings at their starting values. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225220000_horsegpt_video_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('video_max_seconds', '0'::jsonb, false, false, 'The longest run or ride video a member can add. 0 means there is no limit.', 'integer', 0, 3600, null, false, 'Longest video', 'Video', 'seconds'),
  ('video_max_mb', '0'::jsonb, false, false, 'The biggest video a member can add. 0 means only the storage limit of 500 MB holds.', 'integer', 0, 500, null, false, 'Biggest video', 'Video', 'megabytes'),
  ('video_min_fps', '24'::jsonb, false, false, 'A video with fewer pictures a second than this is still kept, but the run clock says the time is rough.', 'integer', 10, 240, null, false, 'Pictures a second needed to time a run', 'Video', 'pictures'),
  ('video_browse_shown', '24'::jsonb, false, false, 'How many runs the library and the public list show before Show more.', 'integer', 6, 100, null, false, 'Runs shown at a time', 'Video', 'runs'),
  ('video_board_shown', '25'::jsonb, false, false, 'How many horses the fastest filmed runs list of an arena shows.', 'integer', 3, 200, null, false, 'Runs on an arena list', 'Video', 'runs'),
  ('video_tags_max', '10'::jsonb, false, false, 'How many tags one run can carry.', 'integer', 0, 50, null, false, 'Tags on a run', 'Video', 'tags'),
  ('video_voice_seconds', '120'::jsonb, false, false, 'How long a coach''s voice note on a video can be.', 'integer', 5, 600, null, false, 'Longest voice note', 'Video', 'seconds'),
  ('video_match_days', '1'::jsonb, false, false, 'How far from the run''s date a saved result can be to be offered as its official time.', 'integer', 0, 14, null, false, 'Days to look for the official time', 'Video', 'days'),
  ('video_streak_weeks', '2'::jsonb, false, false, 'How many weeks in a row with a filmed run before the streak is shown.', 'integer', 1, 52, null, false, 'Weeks before a streak shows', 'Video', 'weeks'),
  ('video_recap_runs_min', '1'::jsonb, false, false, 'How many filmed runs a horse needs in a season before its season card is made.', 'integer', 1, 100, null, false, 'Runs needed for a season card', 'Video', 'runs'),
  ('video_upload_retry_hours', '72'::jsonb, false, false, 'How long a phone keeps a video that didn''t send and tries it again. After that it asks the member what to do.', 'integer', 1, 720, null, false, 'Keep trying to send a video for', 'Video', 'hours'),
  ('video_reel_runs_max', '12'::jsonb, false, false, 'How many runs one highlight reel can join.', 'integer', 1, 50, null, false, 'Runs in one reel', 'Video', 'runs'),
  ('video_ad_fee_percent', '8'::jsonb, false, false, 'The part of an ad on an event''s videos that HorseGPT keeps. No ad money moves until real payments are on.', 'integer', 6, 10, null, false, 'Our part of ads on event videos', 'Video', 'percent'),
  ('video_ad_member_percent', '50'::jsonb, false, false, 'How much of what is left of an ad on a clip goes to the rider who claimed it. The rest goes to the event.', 'integer', 0, 100, null, false, 'The rider''s part of ads on their clip', 'Video', 'percent'),
  ('video_clip_fee_cents', '0'::jsonb, false, false, 'The starting fee for claiming a clip from an event''s video. Each event can have its own. Clips with a fee can''t be claimed until real payments are on.', 'integer', 0, 10000, null, false, 'Fee to claim an event clip', 'Video', 'cents'),
  ('video_clip_seconds', '45'::jsonb, false, false, 'How long each clip is when an event''s video is cut by the draw order, unless the list gives its own times.', 'integer', 10, 600, null, false, 'Length of one event clip', 'Video', 'seconds'),
  ('video_ai_frames', '6'::jsonb, false, false, 'How many pictures of a run are sent for the AI''s notes.', 'integer', 1, 12, null, false, 'Pictures the AI looks at for run notes', 'Video', 'pictures'),
  ('video_default_audience', '"everyone"'::jsonb, false, false, 'Who can see a run when a member hasn''t picked: everyone, followers, team or only_me. Hoof, saddle and gait looks are always private to start.', 'text', null, null, 20, false, 'Who sees a new run', 'Video', null),
  ('video_default_audience_young', '"everyone"'::jsonb, false, false, 'Who can see a run when a rider under 18 hasn''t picked: everyone, followers, team or only_me. Under 13 with no linked parent always starts on only_me.', 'text', null, null, 20, false, 'Who sees a new run by a rider under 18', 'Video', null),
  ('video_slow_speeds', '"0.125, 0.25, 0.5, 1, 2"'::jsonb, false, false, 'The speeds the player offers, with commas between. 1 is normal.', 'text', null, null, 80, false, 'Playback speeds', 'Video', null),
  ('video_tags', '"Tipped barrel; Broke pattern; Slipped; Great turn; Late to the first; Personal best; New horse; Practice"'::jsonb, false, false, 'The words members can tag a run with, with semicolons between.', 'text', null, null, 1000, false, 'Tags for runs', 'Video', null),
  ('video_ground', '"Good; Deep; Hard; Slick; Muddy; Grass"'::jsonb, false, false, 'The kinds of ground members can pick for a run, with semicolons between.', 'text', null, null, 400, false, 'Kinds of ground', 'Video', null),
  ('video_points', '"nose: start, b1, b2, b3, finish; leg: b1_in, b1_out, b2_in, b2_out, b3_in, b3_out, finish; hip: start, b1, b2, b3, finish"'::jsonb, false, false, 'Which crossings a run is measured at: the horse''s nose (5), the rider''s leg (7) and the horse''s hip (5). Places: start, b1_in, b1, b1_out, the same for b2 and b3, and finish.', 'text', null, null, 1000, false, 'The 17 crossing points', 'Video', null),
  ('video_season_ends', '"12-15"'::jsonb, false, false, 'The month and day a season card is closed, like 12-15.', 'text', null, null, 5, false, 'Season ends', 'Video', null),
  ('video_gait_words', '"This is a hint from a video, never a diagnosis. Video misses a lot. If your horse is sore, won''t put weight on a leg, or changes suddenly, call your vet."'::jsonb, false, false, 'The words shown with every gait look.', 'text', null, null, 600, false, 'Words under a gait check', 'Video', null),
  ('video_music', '""'::jsonb, false, false, 'Licensed songs members can put on a reel, one per line: the name, a bar, then the https address of the file. Empty means reels have no music.', 'text', null, null, 4000, true, 'Music for reels', 'Video', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'video-ai', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('video_max_seconds', 'video_max_mb', 'video_min_fps', 'video_browse_shown', 'video_board_shown', 'video_tags_max', 'video_voice_seconds', 'video_match_days', 'video_streak_weeks', 'video_recap_runs_min', 'video_upload_retry_hours', 'video_reel_runs_max', 'video_ad_fee_percent', 'video_ad_member_percent', 'video_clip_fee_cents', 'video_clip_seconds', 'video_ai_frames', 'video_default_audience', 'video_default_audience_young', 'video_slow_speeds', 'video_tags', 'video_ground', 'video_points', 'video_season_ends', 'video_gait_words', 'video_music')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('video_runs_public', true, false, 'Lets members share a run with everybody on HorseGPT, and shows the list of everybody''s runs. Off keeps every run to its rider, team and coaches.'),
  ('video_record', false, false, 'Filming a run inside the app, with the guide for where to stand. While it is off the button opens the phone''s own camera. Starts off until the site lets its pages use the camera.'),
  ('video_points_17', true, false, 'The 17 crossing points and turn measurements on a run.'),
  ('video_scorecard', true, false, 'The two-page scorecard, the points file, the arena map and the stick figures.'),
  ('video_compare', true, false, 'Two runs side by side or laid over each other.'),
  ('video_voice_notes', true, false, 'Voice notes on a video.'),
  ('video_voice_to_young', true, false, 'Lets any adult who can comment leave a voice note for a rider under 18. Off keeps it to a linked parent and an invited coach.'),
  ('video_reels', true, false, 'Highlight reels and clips to share, made on the member''s own phone.'),
  ('video_recaps', true, false, 'The season card and runs from this day in earlier years.'),
  ('video_streaks', true, false, 'Weeks in a row with a filmed run.'),
  ('video_boards', true, false, 'Fastest filmed runs at each arena. Always marked as filmed runs, not official results.'),
  ('video_official_match', true, false, 'Offers a member''s saved result as the official time of a filmed run.'),
  ('video_event_clips', false, false, 'Clips cut from an event''s own video by the draw order, and claiming them. Starts off until an event has given written permission.'),
  ('video_ai_notes', false, false, 'The AI''s coaching notes on a run. Starts off until it has passed a test with a real AI.'),
  ('video_ask_frame', false, false, 'Asking the AI about one picture of a run. Starts off until it has passed a test with a real AI.')
on conflict (key) do nothing;

-- What the AI is told for each kind of look. The eight looks are the same words the app used before, moved here so staff can edit them.
-- {{pelvis}} is filled in by the app with the usual name of that sign, and {{reader}} with who reads the notes.
insert into horsegpt.prompts (key, version, body, active, notes) values
  ('look.base', 1, 'You are HorseGPT''s video and photo helper for horse people. You are looking at still pictures (photos, or frames taken from a video, labelled "Picture 1", "Picture 2" and so on, with the time in the video when there is one).
Rules:
- Describe only what the pictures show. If something can''t be judged from still pictures, say so plainly.
- Plain, friendly words a horse owner understands. Short sentences. No jargon without a quick explanation.
- Never give a diagnosis and never claim certainty. Use words like "very likely", "likely", "possible".
- When you mention a picture, use its number. Only mention picture numbers that exist.
- If the pictures are too dark, blurry, far away or don''t show a horse, say that in retake_tips and keep other answers short.
- Answer in the schema only.', true, 'Video app, first version'),
  ('look.ride', 1, 'Task: ride or run feedback, like a kind, experienced coach. Give what went well, exactly 3 things to work on (most important first, each with one drill to try), notes on the rider''s position (eyes, hands, seat, legs, balance), notes on the horse, and an observation for each picture that shows something worth noting. Match the discipline''s standards.', true, 'Video app, first version'),
  ('look.gait', 1, 'Task: describe movement for a lameness check, from frames of a straight-line trot away and towards the camera and a circle. Look for head nod (head goes up when a sore front leg lands), hip hike or {{pelvis}}, shorter steps on one side, uneven foot placement, and reluctance. Only describe what is visible in these frames. Still frames miss a lot: say so. NEVER say or suggest the horse is sound, fine, healthy or not lame. NEVER name a cause or a condition. In call_vet_if list plain signs that mean call the vet now (for example: won''t put weight on a leg, heat or swelling, a sudden change, the lameness gets worse). In tell_your_vet write 2 to 4 sentences the owner can read to their vet: what was filmed, which leg or side looked different if any, and when.', true, 'Video app, first version'),
  ('look.hoof', 1, 'Task: hoof photo notes for an {{reader}} to discuss with their farrier. Look at visible balance (side to side, toe and heel), hoof-pastern angle, heel height, toe length, flares, cracks, chips, shoe fit if shod, and the sole and frog if the bottom is shown. Each finding should end with a question the owner can ask their farrier. You are not a farrier: never say the hoof is fine or tell them to change the trim themselves.', true, 'Video app, first version'),
  ('look.saddle', 1, 'Task: saddle-fit photo notes. Look for bridging (contact only at front and back), wither clearance (about two to three fingers is commonly suggested; say if it looks tight), whether the seat''s lowest point is in the middle and level, whether the saddle sits behind the shoulder blade, and gullet clearance along the spine. Give questions to ask a qualified saddle fitter. Photos can''t replace a fitter checking by hand: say so.', true, 'Video app, first version'),
  ('look.conformation', 1, 'Task: conformation notes from photos. Describe build in plain words area by area (head and neck, shoulder, back and loin, hip, legs, feet): strengths and points to keep an eye on for the horse''s job. Be kind and balanced. Caveat: photos depend on angle and how the horse stands.', true, 'Video app, first version'),
  ('look.body_condition', 1, 'Task: estimate the Henneke body condition score (1 = poor, 5 = moderate, 9 = extremely fat; halves allowed) from photos, looking at the six Henneke areas: neck, withers, loin (back), tailhead, ribs, and behind the shoulder. Give a note per area, your reasoning, how sure you are, and safe next steps (feel the ribs and crest by hand, talk to your vet before big feed changes). Caveat: a photo can''t feel fat cover, and coat, angle and light change how a horse looks.', true, 'Video app, first version'),
  ('look.breed', 1, 'Task: guess the likely breed or type and the coat color from photos, with how sure you are for each, and describe visible markings. Never state a breed as fact: only papers or a DNA test can prove it.', true, 'Video app, first version'),
  ('look.markings', 1, 'Task: describe this horse''s coat color and markings (face, each leg, brands, scars, whorls, spots), then compare with the member''s own horses listed in the message (and their photos, when sent, labelled with the horse''s number). Suggest which of the member''s horses this could be, with how sure you are and why, by the horse''s number in the list. If none fit, return no matches. Never claim it is definitely a given horse.', true, 'Video app, first version'),
  ('video.notes', 1, 'You are HorseGPT''s run coach for timed events such as barrel racing. You get one run''s measured numbers, the same horse''s best run when there is one, and sometimes still pictures from the video.
Rules:
- Use only the numbers and pictures you are given. Never make up a time, a distance or a result.
- Say where the most time went first, then what is most likely behind it, then one drill or change to try for each point.
- If a number is missing, don''t guess it. Say what to measure next time.
- Plain, friendly words a rider understands. Short sentences.
- Never talk about lameness, pain or soundness. If something in a picture worries you, say to have a vet look.
- Never comment on a rider''s body, weight or looks. Position notes only.
- Answer in the schema only.', true, 'Video app, first version'),
  ('video.frame', 1, 'You are HorseGPT''s video helper. The member paused a run or ride video and asks about that one picture.
Rules:
- Describe only what this picture shows. One picture can''t show movement: say so when the question is about movement.
- Plain, friendly words. At most 5 short sentences.
- Never give a diagnosis, and never say a horse is sound or lame.
- Never say who a person is or comment on a person''s looks.
- If the picture can''t answer the question, say what picture would.
- Answer in the schema only.', true, 'Video app, first version')
on conflict (key, version) do nothing;
