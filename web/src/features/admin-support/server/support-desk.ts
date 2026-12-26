import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// The support desk (migration 20261225200200_horsegpt_support_desk.sql): the list, its numbers, the sorting rules,
// who a ticket can go to, and the member's own rating.
export const DESK_PAGE = 200;
const DESK_MOST = 500;

export type DeskRow = {
  id: string; ticket_no: number; topic: string; subject: string; status: "open" | "waiting" | "closed"; urgency: string; labels: string[];
  assigned_to: string | null; assigned_name: string | null; member_name: string | null; member_no: number | null; about_child: boolean;
  late: boolean; rating: string | null; created_at: string; updated_at: string | null;
};
export type DeskNumbers = { new: number; open: number; waiting: number; closed: number; late: number; first_reply_hours: number | null; good: number; okay: number; bad: number };
export type Staff = { user_id: string; name: string; role: string };
export type SortRuleRow = {
  id: string; name: string; topics: string[]; words: string[]; about_child: boolean | null; set_urgency: string | null;
  assign_to: string | null; assign_name: string | null; add_label: string | null; sort: number; active: boolean;
};

export async function deskList(status: string | null, who: string | null, search: string | null, limit = DESK_PAGE) {
  const sb = await supabaseServer();
  return loadRows<DeskRow>(sb.rpc("admin_desk", { p_status: status, p_who: who, p_search: search, p_limit: limit }));
}

// There is no one-ticket read, so search the desk by the ticket's own subject and pick it out.
export async function deskTicket(id: string, subject: string | null) {
  const r = await deskList(null, null, subject, DESK_MOST);
  return { state: r.state, row: r.rows.find((t) => t.id === id) ?? null };
}

export async function deskNumbers(days: number) {
  const sb = await supabaseServer();
  return loadRows<DeskNumbers>(sb.rpc("admin_desk_numbers", { p_days: days }));
}

export async function staffList() {
  const sb = await supabaseServer();
  return loadRows<Staff>(sb.rpc("admin_list_admins"));
}

export async function sortRules() {
  const sb = await supabaseServer();
  return loadRows<SortRuleRow>(sb.rpc("admin_sort_rules"));
}

export async function myRating(id: string) {
  const sb = await supabaseServer();
  return loadRows<{ can_rate: boolean; rating: string | null }>(sb.rpc("support_my_rating", { p_ticket: id }));
}
