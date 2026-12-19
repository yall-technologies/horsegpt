import "server-only";
import { call } from "./call";

// A page's update channel (team or follower) or my private conversation with the page (horsegpt.dm_page_open /
// dm_page_inbox_open). The database checks following, the team and the minor rule.
export type PageChat = "channel" | "inbox";

export const openPageChat = (which: PageChat, page: string) =>
  call<string>(which === "channel" ? "dm_page_open" : "dm_page_inbox_open", { p_page: page });
