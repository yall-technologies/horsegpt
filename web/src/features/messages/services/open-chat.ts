import "server-only";
import { call } from "./call";

// The one shared chat for a group or a team page (horsegpt.dm_group_open / dm_team_open, change file M3). The database
// checks membership; the refusal comes back as a plain sentence.
export type ChatOf = "group" | "team";

export const openChat = (of: ChatOf, id: string) =>
  call<string>(of === "group" ? "dm_group_open" : "dm_team_open", of === "group" ? { p_group: id } : { p_page: id });
