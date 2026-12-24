// Shared words and rules for the People screens (shared ownership and roles). Safe on the client and the server.
// Rule numbers (R1..R32) match the design doc "HorseGPT shared ownership and roles".

export type PageKind = "animal" | "profile";
export type Access = "Full owner" | "Can edit" | "Can add records" | "Can view";
export const ACCESS_LEVELS: Access[] = ["Can view", "Can add records", "Can edit", "Full owner"];

// Plain words with examples (2.111: "what is the permission between editors?"). Each level includes the ones below it.
export const ACCESS_HELP: Record<Access, string> = {
  "Full owner": "Everything: who is listed, owner shares and selling. Only owners can have this.",
  "Can edit": "Everything above, plus change the horse's facts and records (name, papers, health). Can't add or remove people or sell.",
  "Can add records": "See it, and add their own entries: a ride, a shoeing, a vet note. Can't change facts or who's listed.",
  "Can view": "See the page and the records shared with them. Can't add or change anything.",
};

export type Role =
  | "owner" | "lessee" | "breeder" | "trainer" | "rider" | "lives_at" | "stands_at" | "nominator" | "agent" | "care_provider"
  | "stallion_manager" | "manager" | "staff" | "client" | "producer" | "sponsor";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner", lessee: "Lessee", breeder: "Breeder", trainer: "Trainer", rider: "Rider", lives_at: "Lives at", stands_at: "Stands at",
  nominator: "Nominator", agent: "Agent", care_provider: "Vet or farrier", stallion_manager: "Stallion manager", manager: "Manager",
  staff: "Staff", client: "Client", producer: "Producer", sponsor: "Sponsor",
};
export const roleName = (r: string) => ROLE_LABEL[r as Role] ?? r.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());

// What someone can be on each kind of page (R1). Breeder also comes from papers (R13), but an owner must be able to add one by
// hand when there are no papers yet (Kinnon 2.112 / 2.103: "I can't add a breeder to this horse").
export const HORSE_ROLES: Role[] = ["owner", "breeder", "lessee", "trainer", "rider", "lives_at", "care_provider", "agent", "nominator", "stands_at", "stallion_manager"];
export const PAGE_ROLES: Role[] = ["owner", "manager", "staff", "trainer", "client", "agent"];
export const EVENT_ROLES: Role[] = ["owner", "producer", "manager", "staff", "sponsor"];

// Highest access each role can hold (R4, R12, R22). Only owners are Full owner.
const TOP: Record<Role, Access> = {
  owner: "Full owner", lessee: "Can edit", trainer: "Can edit", agent: "Can edit", stallion_manager: "Can edit", manager: "Can edit", producer: "Can edit",
  rider: "Can add records", lives_at: "Can add records", stands_at: "Can add records", care_provider: "Can add records", staff: "Can add records",
  breeder: "Can view", nominator: "Can view", client: "Can view", sponsor: "Can view",
};
export function accessFor(role: Role): Access[] {
  return ACCESS_LEVELS.slice(0, ACCESS_LEVELS.indexOf(TOP[role] ?? "Can view") + 1);
}
export function defaultAccess(role: Role): Access {
  if (role === "owner") return "Full owner";
  const list = accessFor(role);
  return list.includes("Can add records") ? "Can add records" : (list[list.length - 1] ?? "Can view");
}
export const isAccess = (v: string): v is Access => (ACCESS_LEVELS as string[]).includes(v);
export const isRole = (v: string): v is Role => v in ROLE_LABEL;

// One line on a page's People tab (horsegpt.page_people joined with the party's name).
export type Line = {
  id: string;
  party_kind: "person" | "business";
  name: string;
  slug: string | null;            // business page, when there is one
  role: Role;
  detail: string | null;          // "barrels", "Assistant trainer"
  share_pct: number | null;       // owners only; null when the viewer may not see shares (R5)
  joint_no_split: boolean;
  access: Access;
  is_primary: boolean;
  status: "invited" | "active" | "declined" | "expired" | "cancelled" | "ended";
  confidence: "claimed" | "confirmed" | "papers_on_file" | "verified";
  source: string | null;
  on_horsegpt: boolean;           // false: made from papers, nobody has claimed it yet (R25)
  starts_on: string | null;
  ends_on: string | null;
  invite_expires_at: string | null;
  is_me: boolean;
};

export type PageState = {
  my_access: Access | null;       // null: not on this page
  my_line_id: string | null;
  claimed: boolean;
  frozen: boolean;                // a dispute is open (R21)
  lease_open: boolean;            // R12
  lien_on_file: boolean;          // R27
  cooldown_until: string | null;  // R9
};
export const EMPTY_STATE: PageState = { my_access: null, my_line_id: null, claimed: true, frozen: false, lease_open: false, lien_on_file: false, cooldown_until: null };

export function statusTag(l: Pick<Line, "status" | "confidence" | "on_horsegpt" | "name">): { text: string; tone: "ok" | "warn" | "neutral" | "danger" } {
  if (!l.on_horsegpt) return { text: "Not on HorseGPT yet", tone: "neutral" };
  if (l.status === "invited") return { text: `Waiting for ${firstWord(l.name)}`, tone: "warn" };
  if (l.status === "ended") return { text: "Ended", tone: "neutral" };
  if (l.status === "declined") return { text: "Declined", tone: "neutral" };
  if (l.status === "expired") return { text: "Invite ran out", tone: "neutral" };
  if (l.confidence === "verified") return { text: "Verified", tone: "ok" };
  if (l.confidence === "papers_on_file") return { text: "Papers on file", tone: "ok" };
  if (l.confidence === "confirmed") return { text: "Confirmed", tone: "ok" };
  return { text: "Said so", tone: "neutral" };
}

export function firstWord(name: string) {
  const w = name.trim().split(/\s+/)[0] ?? name;
  return w.length > 2 ? w : name;
}

export function initials(name: string) {
  const w = name.replace(/\b(LLC|Inc|Co)\b\.?/gi, "").trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "?") + (w.length > 1 ? (w[1] ?? "")[0] : "")).toUpperCase();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function shortDate(iso: string | null | undefined, withDay = true) {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const mon = MONTHS[Number(m[2]) - 1];
  return withDay ? `${mon} ${Number(m[3])}, ${m[1]}` : `${mon} ${m[1]}`;
}

export function pct(n: number | null | undefined) {
  if (n == null) return "";
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

// Base address of a page's People screens.
export function peopleBase(kind: PageKind, ref: string, name?: string) {
  if (kind === "profile") return { base: `/profiles/${ref}/people`, back: `/profiles/${ref}`, q: "" };
  const q = name ? `?name=${encodeURIComponent(name)}` : "";
  return { base: `/horses/${encodeURIComponent(ref)}/people`, back: `/horses/${encodeURIComponent(ref)}${q}${q ? "&" : "?"}tab=people`, q };
}

// Messages shown after a form posts and comes back (?msg=...).
export const MESSAGES: Record<string, { text: string; error?: boolean }> = {
  sent: { text: "Invite sent inside HorseGPT: it's on their Needs you list. They show as Waiting until they say yes." },
  added_send: { text: "Added to the list. No invite has gone out yet: type their email or cell number below to send it, or copy the link." },
  change_sent: { text: "Sent for approval. Shares move only when everyone has said yes." },
  sale_sent: { text: "Sent to everyone who has to sign. Nothing changes until they all say yes." },
  sale_cancelled: { text: "Sale cancelled. Nothing changed." },
  accepted: { text: "Done. You said yes." },
  declined: { text: "Declined. Nobody was told why." },
  later: { text: "Left for later. It stays here until it runs out." },
  access_saved: { text: "Access changed." },
  primary_sent: { text: "Asked them to become Primary contact. It changes when they say yes." },
  horse_same: { text: "Saved: same horse. The two pages join after tonight's update." },
  horse_different: { text: "Saved: different horses. The pages stay separate." },
  horse_waiting: { text: "Saved: same horse. The pages join once the other rider or HorseGPT staff agree." },
  horse_closed: { text: "That one was already settled. Nothing changed." },
  removed: { text: "Removed. Their name stays on the history." },
  left: { text: "You left this page. Your name stays on the history." },
  objection_window: { text: "Removal sent. The other owners have 3 days to object before it takes effect." },
  cancelled: { text: "Invite cancelled." },
  claim_sent: { text: "Claim sent. We'll tell you when it's checked." },
  request_sent: { text: "Request sent. The page's owners have 3 days to answer, then HorseGPT staff look at your proof." },
  already: { text: "You're already on this page's team.", error: true },
  too_many: { text: "You've sent a lot of requests today. Try again tomorrow.", error: true },
  request_cancelled: { text: "Request taken back. The owners won't see it any more." },
  not_ready: { text: "This isn't switched on yet. Nothing was changed: try again later.", error: true },
  failed: { text: "That didn't save. Check your signal and try again.", error: true },
  frozen: { text: "This page is under review, so nothing can be added, removed or sold right now.", error: true },
  not_allowed: { text: "Only owners with Full owner access can do that.", error: true },
};
