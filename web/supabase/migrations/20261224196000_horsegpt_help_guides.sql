-- Short guides for event producers, barn managers and people who invite (SAAS-137). The table was here with no rows and no screen.
-- Words are rows, changed on Admin, Guides, never in code. Changes no saved row: a guide staff already wrote under the same name is kept.
-- Undo: supabase/undo/UNDO_20261224196000_horsegpt_help_guides.sql
insert into horsegpt.help_articles (slug, title, area, screen_path, sort, body, published)
select v.slug, v.title, v.area, v.screen_path, v.sort, v.body, true from (values
  ('set-up-your-event', 'Set up your event', 'event_producers', '/producer', 10, 'You need an approved producer application before riders can see an event. You can build a draft while you wait.
1. Open "Producer" and tap "Create an event".
2. Fill in the name, the kind of event, the dates and the place. Standing at the arena? Tap "Use my location".
3. Save it. It starts as a draft only you and your staff see.
4. Open "Classes" and tap "Add a class" for each one, with its entry fee and start time.
5. Selling stalls, RV spots or shavings? Put them on the "Stalls and extras price list".
6. When it looks right, open "Details" and tap "Publish event".
Made a mistake after publishing? Tap "Unpublish", fix it, and publish again.'),
  ('entries-and-draw', 'Take entries and make the draw', 'event_producers', '/producer', 20, 'Entries from riders show up by class as they come in. Walk-ins go in the same list, so the draw has everyone.
1. Open your event and tap "Entries".
2. For a rider at the window, use "Add a walk-in entry".
3. When entries are closed, open "Draw" and pick the class.
4. Set how many runs between drags, and how many runs a rider needs between two horses.
5. Make the draw, check it, then tap "Print the draw".
Ride times need the class start time. Set it under "Classes".'),
  ('run-show-day', 'Run show day', 'event_producers', '/producer', 30, 'Everything on show day is on your event''s page.
1. Tap "Check in at the gate" and scan the rider''s code, or type the back number.
2. Use "Arena status" to tell riders if you are running late, dragging or on a break. Tap "Post to riders".
3. Open "Scoring" and tap "Open scorer". Enter each run as it happens, in the order of go.
4. Has your timer got its own file? Use "Import times from a timer".
5. When every run is in, tap "Finalize". Until then riders see "Unofficial for now".'),
  ('event-money-and-staff', 'Money, staff and paperwork', 'event_producers', '/producer', 40, 'HorseGPT keeps the book. It doesn''t take entry money for you yet.
1. Open "Money" and tap "Add a money line" for each thing paid or owed.
2. Look at "Purses by class" to see what each class pays.
3. Open "Staff and volunteers" to add people who help. They only see what their job needs.
4. Under "Add volunteer shifts", say the job, the hours and how many people. Members can take a shift from the event''s page.
5. Under "Sanction paperwork", keep track of what you sent to each association.
6. After the show, open "Report" for the whole event on one page.'),
  ('start-your-barn-team', 'Start your barn team', 'barn_managers', '/barn/team', 10, 'Everyone sees only what their role needs. Clients see only their own horses.
1. Open "Team and chores" and go to "Invite someone".
2. Type their email, pick a role and tap "Make invite link".
3. Send them the link. It works once and ends after 7 days.
4. Use "Add a chore" to give someone a job. It shows on their list and on the shared calendar.
5. Tap "Add a shift" to plan who works when.
6. Staff tap "Clock in" and "Clock out". You can download the week''s hours.
Before you leave for the day, tap "Leave note" so the next person knows who was off their feed.'),
  ('feed-board', 'Use the feed board', 'barn_managers', '/barn/feed', 20, 'The feed board shows what each horse gets at each feeding, and what is late.
1. Open "Feed board", then "Feed plans".
2. Pick a horse and tap "Add feed". Say what, how much and which feeding.
3. At feeding time, tap "Fed" for each horse, or "All fed" when they all are.
4. Tap "Print the feed chart" for the wall, or "Aisle TV screen" for a screen in the barn.
5. Changing a horse''s feed? Use "Switch feeds slowly" to write the steps day by day.
If a horse has a health problem, ask your vet before you change its feed.'),
  ('barn-checklists', 'Daily rounds and checklists', 'barn_managers', '/barn/checklists', 30, 'A round that nobody finished shows as missed, so nothing is forgotten quietly.
1. Open "Checklists" and tap "Start from a ready-made round", or "Make a checklist" for your own.
2. Write one thing to check per line. End a line with a space and a star to tick it for each horse.
3. On the round, tap "Mark all done", or tick each line.
4. Saw a problem? Pick "Something''s wrong", write what you saw and save it. The owner is told.'),
  ('barn-billing', 'Bill your clients', 'barn_managers', '/barn/billing', 40, 'You need to be the barn''s owner, or a manager with money access.
1. First add the client on "Team and chores" with the role Client.
2. Open "Billing" and tap "Add a board plan". Pick the client and horse, and type the price per month.
3. At the end of the month, tap "Make invoices". You get one draft per client.
4. Check each draft, then tap "Send to client". Nothing goes out until you do.
5. Paid by cash or check? Tap "Mark paid (cash or check)".'),
  ('barn-waivers', 'Get waivers signed', 'barn_managers', '/barn/waivers', 50, 'Write a form once and everyone signs it on their phone.
1. Open "Waivers" and write your form.
2. Copy the sign link and send it to riders or owners. They open it, read it and sign.
3. Look under "Signed" to see who has signed and who hasn''t.
Each signature keeps the exact words that were signed. HorseGPT doesn''t check if a form meets your state''s law. Ask an attorney.'),
  ('invite-people', 'Invite people', 'inviting_people', '/invite', 10, 'HorseGPT is invite only. Every new member comes from a link like yours.
1. Open "Invite someone".
2. Type their email and tap "Make invite link".
3. Tap "Copy link", "Send by text" or "Send by email".
4. Each link is for one person and works once.
5. Look at "Your invites so far" to see how many were opened and how many joined.'),
  ('earn-from-invites', 'How earning from invites works', 'inviting_people', '/invite', 20, 'Members earn from the paid accounts they invite, through Yalls Affiliates. Your earnings say "Coming soon" until the program opens.
- You earn only when someone pays for a real plan. Nothing is paid just for signing people up.
- The invite is the record. If they joined with your link, it is already saved.
- Earnings aren''t guaranteed.
You don''t have to do anything now. Invites you make today count as yours.')
) as v(slug, title, area, screen_path, sort, body)
on conflict (slug) do nothing;

-- Staff add or change a guide, with a reason in the audit log. Taking one down hides it; nothing is deleted.
create or replace function horsegpt.admin_save_guide(p_id uuid, p_slug text, p_title text, p_body text, p_area text, p_screen text, p_sort integer, p_published boolean, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change guides' using errcode = '42501'; end if;
  if p_id is null then
    insert into horsegpt.help_articles (slug, title, body, area, screen_path, sort, published, updated_by)
    values (p_slug, btrim(p_title), btrim(p_body), p_area, nullif(btrim(p_screen), ''), p_sort, p_published, (select auth.uid())) returning id into v_id;
  else
    select to_jsonb(h) - 'tsv' into v_before from horsegpt.help_articles h where h.id = p_id for update;
    if v_before is null then raise exception 'HG_NOT_FOUND: no guide with that id' using errcode = 'P0002'; end if;
    update horsegpt.help_articles h set title = btrim(p_title), body = btrim(p_body), area = p_area, screen_path = nullif(btrim(p_screen), ''),
      sort = p_sort, published = p_published where h.id = p_id returning h.id into v_id;
  end if;
  perform horsegpt.audit_write(case when p_id is null then 'guide.add' else 'guide.update' end, 'help_article', v_id::text, v_before,
    (select to_jsonb(h) - 'tsv' from horsegpt.help_articles h where h.id = v_id), p_reason);
  return v_id;
end $$;
revoke all on function horsegpt.admin_save_guide(uuid, text, text, text, text, text, integer, boolean, text) from public, anon;
grant execute on function horsegpt.admin_save_guide(uuid, text, text, text, text, text, integer, boolean, text) to authenticated;
