// The invite program as the screens show it: people who joined on each level, what each level's share is, and the money. Pure.
export type ProgramLevel = { level: number; people: number; share_pct: number };
export type InviteProgram = {
  levels: ProgramLevel[]; waiting_cents: number; ready_cents: number; paid_cents: number; test_cents: number;
  hold_days: number; to_parent: boolean; followers: number; disclosure: string | null; posts: string[] | null;
};
export type InviteEarning = {
  id: string; tier: number; what: string; amount_cents: number; currency: string;
  state: "waiting" | "ready" | "paid" | "taken_back"; ready_on: string; test_mode: boolean; at: string;
};
export type TeamPageRow = { id: string; name: string };

export const LEVEL_WORDS: Record<number, string> = {
  1: "People you invited", 2: "People they invited", 3: "Third level", 4: "Fourth level",
};
export const STATE_WORDS: Record<InviteEarning["state"], string> = { waiting: "Waiting", ready: "Ready", paid: "Paid", taken_back: "Taken back" };
const WHAT: Record<string, string> = { plan: "A plan", course: "A course", video: "A video", membership: "A membership" };
export const whatWord = (kind: string) => WHAT[kind] ?? "A purchase";

/** The words that go with a shared link: the post, the link, and the line saying the sender may earn. */
export function postWithLink(post: string, link: string, disclosure: string | null): string {
  return [post, link, disclosure].filter(Boolean).join("\n\n");
}

export const TEAM_ROLES = { staff: "Staff", admin: "Admin", client: "Client", vet: "Vet", viewer: "Can look only" } as const;
export type TeamRole = keyof typeof TEAM_ROLES;
export const isTeamRole = (v: string): v is TeamRole => Object.hasOwn(TEAM_ROLES, v);
