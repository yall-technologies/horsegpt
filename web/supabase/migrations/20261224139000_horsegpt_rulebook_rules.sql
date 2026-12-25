-- What each association's own rulebook says about penalties, no times, patterns, time limits and scoring.
-- Every line names the rule and links the page or PDF it was read from on Dec 25, 2026. Shown at /studio/rulebook.
insert into horsegpt.rulebook_orgs (id, kind, name, abbrev, website, status, origin) values
  ('11111111-1111-4111-8111-000000000010', 'association', 'Canadian Professional Rodeo Association', 'CPRA', 'https://rodeocanada.com', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000011', 'association', 'National Reining Horse Association', 'NRHA', 'https://nrha.com', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000012', 'association', 'National Reined Cow Horse Association', 'NRCHA', 'https://www.nrcha.com', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000013', 'association', 'Fédération Equestre Internationale', 'FEI', 'https://www.fei.org', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000014', 'association', 'American Endurance Ride Conference', 'AERC', 'https://aerc.org', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000015', 'association', 'Southern Campdraft Association', 'SCA', 'https://www.campdraft.org.au', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000016', 'association', 'Ranch Sorting National Championships', 'RSNC', 'https://rsnc.us', 'confirmed', 'rulebook'),
  ('11111111-1111-4111-8111-000000000017', 'association', 'National High School Rodeo Association', 'NHSRA', 'https://nhsra.com', 'confirmed', 'rulebook');

insert into horsegpt.rulebook_rules (id, org_id, rule_kind, season_year, season_label, title, amount_text, detail, source_url) values
  ('55555555-5555-4555-8555-000000000001', '11111111-1111-4111-8111-000000000001', 'pattern', 2027, '2027', 'WPRA barrel pattern', '90, 105 and 60 feet at most',
   'Standard pattern: 90 feet between barrels 1 and 2, 105 feet from each to barrel 3, 60 feet to the score line. Never larger without the board; a small arena gets the largest that fits (12.11.1).',
   'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf'),
  ('55555555-5555-4555-8555-000000000002', '11111111-1111-4111-8111-000000000001', 'penalty', 2027, '2027', 'WPRA barrel knocked over', '5 seconds',
   'A barrel knocked over before the run ends adds 5 seconds. Touching a barrel is allowed (12.3.11).',
   'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf'),
  ('55555555-5555-4555-8555-000000000003', '11111111-1111-4111-8111-000000000001', 'penalty', 2027, '2027', 'WPRA breakaway barrier', '10 seconds',
   'Breaking the barrier adds 10 seconds (12.10.3).',
   'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf'),
  ('55555555-5555-4555-8555-000000000004', '11111111-1111-4111-8111-000000000001', 'time_limit', 2027, '2027', 'WPRA breakaway time limit', '30 seconds',
   'A breakaway run has 30 seconds (12.10.4).',
   'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf'),
  ('55555555-5555-4555-8555-000000000005', '11111111-1111-4111-8111-000000000001', 'penalty', 2027, '2027', 'WPRA team roping, one hind foot', '5 seconds',
   'In divisional circuit roping one hind foot adds 5 seconds (2.14.7.4.1 of the roping section).',
   'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf'),
  ('55555555-5555-4555-8555-000000000006', '11111111-1111-4111-8111-000000000001', 'time_limit', 2027, '2027', 'WPRA tie-down and team roping time limit', '60 seconds',
   'In divisional circuit roping both have 60 seconds in the field, penalties not counted (2.12.16 and 2.14.8 of the roping section).',
   'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf'),
  ('55555555-5555-4555-8555-000000000007', '11111111-1111-4111-8111-000000000007', 'no_time', 2026, '2026', 'NBHA barrel knocked over', 'No time',
   'A barrel knocked over is a no time even if it stands up again; so is running off the pattern. Touching a barrel is allowed (Section A rule 8).',
   'https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf'),
  ('55555555-5555-4555-8555-000000000008', '11111111-1111-4111-8111-000000000007', 'pattern', 2026, '2026', 'NBHA barrel pattern', 'No set size',
   'Barrels 1 and 2 at least 15 feet off the side fence, barrel 3 at least 30 feet off the back fence, the timer at least 30 feet from barrel 1 (Section A rule 4).',
   'https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf'),
  ('55555555-5555-4555-8555-000000000009', '11111111-1111-4111-8111-000000000007', 'division', 2026, '2026', 'NBHA payout divisions', 'Half or whole second splits',
   '3D splits are 1 second; 4D are half seconds, or two halves and a whole; 5D are half seconds (Section D rule 3).',
   'https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf'),
  ('55555555-5555-4555-8555-000000000010', '11111111-1111-4111-8111-000000000007', 'payout', 2026, '2026', 'NBHA pay after a knocked barrel', 'None',
   'No prize money goes to a rider who knocks over a barrel (Section D rule 10).',
   'https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf'),
  ('55555555-5555-4555-8555-000000000011', '11111111-1111-4111-8111-000000000004', 'no_time', 2026, '2026', 'BBR World Finals knocked barrel, divisions', 'No time',
   'At the World Finals a knocked barrel in the divisions is a no time.',
   'https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf'),
  ('55555555-5555-4555-8555-000000000012', '11111111-1111-4111-8111-000000000004', 'penalty', 2026, '2026', 'BBR World Finals knocked barrel, futurity', '5 seconds',
   'At the World Finals a knocked barrel in the futurity adds 5 seconds.',
   'https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf'),
  ('55555555-5555-4555-8555-000000000013', '11111111-1111-4111-8111-000000000010', 'pattern', 2025, '2025', 'CPRA barrel pattern', '90, 105 and 60 feet',
   '90 feet between barrels 1 and 2, 105 feet from each to barrel 3, 60 feet to the score line (Section IX).',
   'https://rodeocanada.com/wp-content/uploads/2025/04/2025-CPRA-Rulebook.pdf'),
  ('55555555-5555-4555-8555-000000000014', '11111111-1111-4111-8111-000000000010', 'penalty', 2025, '2025', 'CPRA barrel knocked over', '5 seconds',
   'Each barrel knocked over adds 5 seconds (Section IX B.1).',
   'https://rodeocanada.com/wp-content/uploads/2025/04/2025-CPRA-Rulebook.pdf'),
  ('55555555-5555-4555-8555-000000000015', '11111111-1111-4111-8111-000000000010', 'penalty', 2025, '2025', 'CPRA timed event barrier', '10 seconds',
   'Breaking the barrier adds 10 seconds (Section VIII).',
   'https://rodeocanada.com/wp-content/uploads/2025/04/2025-CPRA-Rulebook.pdf'),
  ('55555555-5555-4555-8555-000000000016', '11111111-1111-4111-8111-000000000010', 'penalty', 2025, '2025', 'CPRA team roping, one hind foot', '5 seconds',
   'One hind foot adds 5 seconds (Section VIII).',
   'https://rodeocanada.com/wp-content/uploads/2025/04/2025-CPRA-Rulebook.pdf'),
  ('55555555-5555-4555-8555-000000000017', '11111111-1111-4111-8111-000000000011', 'scoring', 2026, '2026', 'NRHA score', '70 is average',
   'Each judge scores from 0 up with no top; 70 is an average run. Maneuvers count from 1.5 below to 1.5 above (Rules for judging B.1).',
   'https://nrha.com/wp-content/uploads/2026/05/2026-NRHA-Handbook.pdf'),
  ('55555555-5555-4555-8555-000000000018', '11111111-1111-4111-8111-000000000011', 'scoring', 2026, '2026', 'NRHA five judges', 'High and low dropped',
   'With five judges the highest and the lowest score are dropped. Shows may have two, three or five judges, so totals from different shows do not compare.',
   'https://nrha.com/wp-content/uploads/2026/05/2026-NRHA-Handbook.pdf'),
  ('55555555-5555-4555-8555-000000000019', '11111111-1111-4111-8111-000000000012', 'scoring', 2027, '2027', 'NRCHA score', '60 to 80',
   'Each judge scores each work from 60 to 80; 70 is average (18.3).',
   'https://www.nrcha.com/wp-content/uploads/2026/12/2027-NRCHARuleBook.pdf'),
  ('55555555-5555-4555-8555-000000000020', '11111111-1111-4111-8111-000000000012', 'scoring', 2027, '2027', 'NRCHA several judges', 'Scores are added',
   'Two judges: both added. Three: all added, or the odd one dropped. Five: highest and lowest dropped, three added (12.2.12 to 12.2.14).',
   'https://www.nrcha.com/wp-content/uploads/2026/12/2027-NRCHARuleBook.pdf'),
  ('55555555-5555-4555-8555-000000000021', '11111111-1111-4111-8111-000000000013', 'scoring', 2025, '2025', 'FEI jumping, A tables', '4 penalties a knockdown',
   'The A tables count penalties, then time; the C tables count seconds. The show picks which, and that decides the placing (Articles 236 to 239 and 248).',
   'https://inside.fei.org/sites/default/files/Jumping_Rules_2025_clean.pdf'),
  ('55555555-5555-4555-8555-000000000022', '11111111-1111-4111-8111-000000000013', 'scoring', 2025, '2025', 'FEI dressage', 'Highest percentage wins',
   'Marks run from 0 to 10; the highest total percentage wins (Articles 423 and 425).',
   'https://inside.fei.org/sites/default/files/FEI_Dressage_Rules_2025_Clean_Version.pdf'),
  ('55555555-5555-4555-8555-000000000023', '11111111-1111-4111-8111-000000000014', 'scoring', 2025, '2025', 'AERC placing', 'Order of finish',
   'Placed by order of finish among those who meet the completion rules (rule 7). Rides run from 50 to 150 miles, so times do not compare.',
   'https://aerc.org/wp-content/uploads/2025/07/2025Rules4Web_071725.pdf'),
  ('55555555-5555-4555-8555-000000000024', '11111111-1111-4111-8111-000000000015', 'scoring', 2026, '2026', 'SCA campdraft score', '100 at most a round',
   'Cut out 26, course 4, horse work 70. Scores carry into later rounds, so a total above 100 is several rounds (1.3 and 11.8).',
   'https://www.campdraft.org.au/wp-content/uploads/2026/07/SCA-Large-Print-Rule-Book.pdf'),
  ('55555555-5555-4555-8555-000000000025', '11111111-1111-4111-8111-000000000016', 'scoring', 2025, '2025', 'RSNC ranch sorting', 'Most cattle, then least time',
   'Teams rank by cattle sorted, then the fastest time (2.4.1). No cattle sorted is a no time (4.5.3).',
   'https://rsnc.us/wp-content/uploads/2025/12/RSNC-Rulebook.pdf'),
  ('55555555-5555-4555-8555-000000000026', '11111111-1111-4111-8111-000000000002', 'scoring', 2026, '2026', 'PRCA riding events score', '100 at most',
   'Each judge gives the ride and the animal 0 to 25, so the most is 100 (R9.1.1). The ride must last eight seconds to be marked (R9.1.2).',
   'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf'),
  ('55555555-5555-4555-8555-000000000027', '11111111-1111-4111-8111-000000000002', 'penalty', 2026, '2026', 'PRCA timed event barrier', '10 seconds',
   'Breaking or beating the barrier adds 10 seconds (R10.3.3).',
   'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf'),
  ('55555555-5555-4555-8555-000000000028', '11111111-1111-4111-8111-000000000002', 'penalty', 2026, '2026', 'PRCA team roping, one hind foot', '5 seconds',
   'One hind foot adds 5 seconds (R10.8.8.2).',
   'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf'),
  ('55555555-5555-4555-8555-000000000029', '11111111-1111-4111-8111-000000000002', 'time_limit', 2026, '2026', 'PRCA time limits', '25, 30 and 60 seconds',
   'Tie-down roping 25 seconds (R10.6.3), steer wrestling 60 (R10.7.9), team roping 30 (R10.8.10), steer roping 30 (R10.9.6). A penalty can take the recorded time past the limit.',
   'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf'),
  ('55555555-5555-4555-8555-000000000030', '11111111-1111-4111-8111-000000000017', 'pattern', 2026, '2026', 'NHSRA barrel pattern', '90, 105 and 60 feet at most',
   'At most 90 feet between barrels 1 and 2, 105 feet to barrel 3, 60 feet to the start line, arena permitting (Barrel Racing III.6).',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf'),
  ('55555555-5555-4555-8555-000000000031', '11111111-1111-4111-8111-000000000017', 'penalty', 2026, '2026', 'NHSRA barrel knocked over', '5 seconds',
   'Each barrel knocked over adds 5 seconds, even if it stands up again; off the pattern is a no time (Barrel Racing IV.3 and IV.4).',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf'),
  ('55555555-5555-4555-8555-000000000032', '11111111-1111-4111-8111-000000000017', 'pattern', 2026, '2026', 'NHSRA pole pattern', '21 feet',
   'Six poles 21 feet apart, the first 21 feet from the start line (Pole Bending III.2 and III.5).',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf'),
  ('55555555-5555-4555-8555-000000000033', '11111111-1111-4111-8111-000000000017', 'penalty', 2026, '2026', 'NHSRA pole knocked over', '5 seconds',
   'Each pole knocked over adds 5 seconds; off the pattern is a no time (Pole Bending IV.3 and IV.4).',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf'),
  ('55555555-5555-4555-8555-000000000034', '11111111-1111-4111-8111-000000000017', 'penalty', 2026, '2026', 'NHSRA roping and steer wrestling barrier', '10 seconds',
   'Breaking the barrier adds 10 seconds in breakaway roping and steer wrestling (IV.4 of each).',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf'),
  ('55555555-5555-4555-8555-000000000035', '11111111-1111-4111-8111-000000000017', 'penalty', 2026, '2026', 'NHSRA goat tying', '10 seconds',
   'The horse crossing or touching the rope or goat before the rider signals adds 10 seconds; a tie that does not hold six seconds is a no time (Goat Tying IV.3 and IV.5).',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf'),
  ('55555555-5555-4555-8555-000000000036', '11111111-1111-4111-8111-000000000017', 'scoring', 2026, '2026', 'NHSRA riding events score', '100 at most',
   'Each judge gives the ride and the animal 1 to 25.',
   'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf');

insert into horsegpt.rulebook_watch_pages (id, url, thing_id, why) values
  ('66666666-6666-4666-8666-000000000001', 'https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf', '11111111-1111-4111-8111-000000000001', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000002', 'https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf', '11111111-1111-4111-8111-000000000007', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000003', 'https://rodeocanada.com/wp-content/uploads/2025/04/2025-CPRA-Rulebook.pdf', '11111111-1111-4111-8111-000000000010', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000004', 'https://nrha.com/wp-content/uploads/2026/05/2026-NRHA-Handbook.pdf', '11111111-1111-4111-8111-000000000011', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000005', 'https://www.nrcha.com/wp-content/uploads/2026/12/2027-NRCHARuleBook.pdf', '11111111-1111-4111-8111-000000000012', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000006', 'https://inside.fei.org/sites/default/files/Jumping_Rules_2025_clean.pdf', '11111111-1111-4111-8111-000000000013', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000007', 'https://inside.fei.org/sites/default/files/FEI_Dressage_Rules_2025_Clean_Version.pdf', '11111111-1111-4111-8111-000000000013', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000008', 'https://aerc.org/wp-content/uploads/2025/07/2025Rules4Web_071725.pdf', '11111111-1111-4111-8111-000000000014', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000009', 'https://www.campdraft.org.au/wp-content/uploads/2026/07/SCA-Large-Print-Rule-Book.pdf', '11111111-1111-4111-8111-000000000015', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000010', 'https://rsnc.us/wp-content/uploads/2025/12/RSNC-Rulebook.pdf', '11111111-1111-4111-8111-000000000016', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000011', 'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf', '11111111-1111-4111-8111-000000000002', 'association rulebook'),
  ('66666666-6666-4666-8666-000000000012', 'https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf', '11111111-1111-4111-8111-000000000017', 'association rulebook')
on conflict (url) do nothing;

-- An edit keeps the old line with its end time and saves the new one as the next version, so a rule's history stays readable.
create or replace function horsegpt.rulebook_set_rule(p_id uuid, p_amount text, p_detail text, p_source_url text, p_reason text)
returns horsegpt.rulebook_rules language plpgsql volatile security definer set search_path = '' as $$
declare v_old horsegpt.rulebook_rules; v_new horsegpt.rulebook_rules;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can edit a rule' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if btrim(coalesce(p_detail, '')) = '' then raise exception 'HG_BAD_VALUE: detail' using errcode = '22023'; end if;
  if coalesce(p_source_url, '') !~ '^https://[^[:space:]]+$' then raise exception 'HG_BAD_VALUE: source' using errcode = '22023'; end if;
  update horsegpt.rulebook_rules set valid_to = now() where id = p_id and valid_to is null returning * into v_old;
  if not found then raise exception 'HG_NOT_FOUND: rule' using errcode = '22023'; end if;
  insert into horsegpt.rulebook_rules (org_id, program_id, rule_kind, season_year, season_label, title, amount, amount_text,
    currency, due_text, due_date, detail, source_url, version)
  values (v_old.org_id, v_old.program_id, v_old.rule_kind, v_old.season_year, v_old.season_label, v_old.title,
    case when nullif(btrim(p_amount), '') is not distinct from v_old.amount_text then v_old.amount end, nullif(btrim(p_amount), ''),
    v_old.currency, v_old.due_text, v_old.due_date, btrim(p_detail), p_source_url, v_old.version + 1)
  returning * into v_new;
  perform horsegpt.audit_write('rulebook.rule', 'rulebook_rule', v_new.id::text,
    jsonb_build_object('id', v_old.id, 'amount', v_old.amount_text, 'detail', v_old.detail, 'source', v_old.source_url),
    jsonb_build_object('amount', v_new.amount_text, 'detail', v_new.detail, 'source', v_new.source_url, 'version', v_new.version), btrim(p_reason));
  return v_new;
end $$;
revoke all on function horsegpt.rulebook_set_rule(uuid, text, text, text, text) from public, anon;
grant execute on function horsegpt.rulebook_set_rule(uuid, text, text, text, text) to authenticated;
