import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "clubs",
  name: "ClubBarn",
  status: "rebuilt",
  owns: ["club_barns", "club_offices", "club_riders", "club_officers", "club_meetings", "club_marks", "club_dues", "club_projects", "club_entries", "club_camps", "club_camp_riders", "club_health", "club_pickups", "club_updates", "my_led_clubs", "my_club_riders", "my_clubs_seen", "my_clubs_in", "club_rider_out", "club_member_gone", "club_office_save", "club_rider_join", "club_rider_set", "club_roster", "club_officer_set", "club_officer_list", "club_meeting_save", "club_minutes_save", "club_going", "club_came", "club_dues_add", "club_dues_mark", "club_project_save", "club_entry_add", "club_entry_drop", "club_autofill", "club_project_step", "club_service_check", "club_camp_save", "club_camp_join", "club_camp_list", "club_camp_free", "club_camp_mark", "club_health_save", "club_pickup_set", "club_update_send", "club_export", "club_board", "club_camp_fill", "club_child_changed", "club_family_ok", "club_family_tell", "club_leaders_tell", "club_leads", "club_rider_ok", "club_rider_people", "club_tell"],
  reads: ["groups", "group_members", "my_children", "my_horses", "group_member_list"],
  routes: ["/clubs", "/clubs/[id]", "/clubs/[id]/riders", "/clubs/[id]/rider/[riderId]", "/clubs/[id]/meetings", "/clubs/[id]/meetings/[meetingId]", "/clubs/[id]/dues", "/clubs/[id]/books/[projectId]", "/clubs/[id]/service", "/clubs/[id]/camps", "/clubs/[id]/camps/[campId]", "/clubs/[id]/health/[riderId]", "/clubs/[id]/file", "/print/club/book/[projectId]", "/print/club/camp/[campId]"],
  aiTools: ["graph_read"],
  switches: ["club_camps", "club_autofill", "club_ai_book"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["club_opened"],
  graphPathways: ["directory_org"],
  store: STORE["clubs"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
