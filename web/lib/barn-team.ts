// Barn team words and rules in one place (pure, no database). The database has the final say on who may do what;
// these helpers only decide what to show and how to word it.

export const ROLES = ["manager", "staff", "trainer", "vet", "farrier", "client"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_WORDS: Record<Role, { label: string; about: string }> = {
  manager: { label: "Manager", about: "Runs the barn day to day: can invite and change the team. Only the owner can add one." },
  staff: { label: "Staff", about: "Does the daily care and sees the team calendar." },
  trainer: { label: "Trainer", about: "Sees and plans the care and riding for the horses." },
  vet: { label: "Vet", about: "Sees the horses they care for, with their vet and health records." },
  farrier: { label: "Farrier", about: "Sees the horses they care for and their hoof care records. No vet or health records unless you turn them on." },
  client: { label: "Client", about: "Sees only their own horses at this barn." },
};

export const isRole = (s: unknown): s is Role => typeof s === "string" && (ROLES as readonly string[]).includes(s);
export const roleLabel = (r: string) => (r === "owner" ? "Owner" : r === "family" ? "Family" : ROLE_WORDS[r as Role]?.label ?? "Team member");

// ---- per-role default access ------------------------------------------------
// Health-type record areas. A person with the health switch off can still be given some of these (a farrier gets
// "farrier"). The database (horsegpt.role_default_health / role_default_health_areas) holds the same presets.
export const HEALTH_AREAS = ["health", "vaccines", "farrier", "dental", "breeding"] as const;
export type HealthArea = (typeof HEALTH_AREAS)[number];
export const HEALTH_AREA_WORDS: Record<HealthArea, string> = {
  health: "Vet and health records", vaccines: "Shots and deworming", farrier: "Farrier and hoof care", dental: "Dental", breeding: "Breeding and foaling",
};
export const isHealthArea = (s: unknown): s is HealthArea => typeof s === "string" && (HEALTH_AREAS as readonly string[]).includes(s);

export type Preset = { health: boolean; healthAreas: HealthArea[]; edit: boolean; money: boolean };
/** What a role sees by default. The owner can still change each switch per invite. */
export function rolePreset(role: string): Preset {
  if (role === "farrier") return { health: false, healthAreas: ["farrier"], edit: false, money: false };
  if (role === "vet") return { health: true, healthAreas: [], edit: false, money: false };
  if (role === "family" || role === "other") return { health: true, healthAreas: [], edit: false, money: false };
  return { health: true, healthAreas: [], edit: role === "staff" || role === "trainer", money: false };
}

/** Roles a horse owner can share ONE horse with, in the order the share screen shows them. */
export const SHARE_ROLES = ["vet", "farrier", "trainer", "family"] as const;
export type ShareRole = (typeof SHARE_ROLES)[number];
export const isShareRole = (s: unknown): s is ShareRole => typeof s === "string" && (SHARE_ROLES as readonly string[]).includes(s);
export const SHARE_ROLE_WORDS: Record<ShareRole, { label: string; sees: string }> = {
  vet: { label: "Vet", sees: "The horse, its vet and health records, shots, hoof care, dental and breeding. No money." },
  farrier: { label: "Farrier", sees: "The horse and its farrier and hoof care records. No vet or health records, no money." },
  trainer: { label: "Trainer", sees: "The horse, its health records and riding logs. No money." },
  family: { label: "Family", sees: "The horse and its health records. No money." },
};

/** Plain words for what one set of switches lets someone see. */
export function healthWords(health: boolean, areas: readonly string[] | null | undefined): string {
  if (health) return "Sees health records";
  const a = (areas ?? []).filter(isHealthArea);
  return a.length ? `Health: only ${a.map((x) => HEALTH_AREA_WORDS[x].toLowerCase()).join(", ")}` : "No health records";
}

/** Short plain list of what a person can do, from their switches. */
export function accessWords(m: { role: string; can_see_health: boolean; can_see_money: boolean; can_edit: boolean; all_horses: boolean; acts_for_owner?: boolean; health_areas?: readonly string[] | null }): string[] {
  if (m.role === "owner") return ["Everything at this barn"];
  const out: string[] = [];
  out.push(m.all_horses ? "All horses" : "Chosen horses only");
  if (m.role === "client") return [...out, "Sees their own horses"];
  out.push(healthWords(m.can_see_health, m.health_areas));
  out.push(m.can_edit ? "Can edit" : "View only");
  if (m.can_see_money) out.push("Sees money");
  if (m.acts_for_owner) out.push("Acts for the owner");
  return out;
}

/** What the signed-in person may do on the team screen, from their own row in my_barns. */
export function teamPowers(me: { my_role: string; acts_for_owner: boolean; can_edit?: boolean }) {
  const owner = me.my_role === "owner" || me.acts_for_owner;
  const manage = owner || me.my_role === "manager";
  const team = manage || me.my_role === "staff" || me.my_role === "trainer";
  // The database's "edit" level: the owner (or delegate), or a manager/staff/trainer with the edit switch on.
  const edit = owner || (team && Boolean(me.can_edit));
  return { owner, manage, team, edit };
}

export const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());

export const inviteLink = (origin: string, code: string) => `${origin.replace(/\/+$/, "")}/barn/join/${code}`;
export const isInviteCode = (s: string) => /^[A-Za-z0-9_-]{16,40}$/.test(s);

/** Add or remove one person from an assignee list (no duplicates, at most 20 like the database). */
export function toggleAssignee(list: string[], id: string): string[] {
  const has = list.includes(id);
  const next = has ? list.filter((x) => x !== id) : [...list, id];
  return [...new Set(next)].slice(0, 20);
}

export function assigneeNames(ids: string[], names: Map<string, string>, me: string | null): string {
  if (!ids.length) return "Not assigned";
  return ids.map((i) => (i === me ? "You" : names.get(i) ?? "Team member")).join(", ");
}

// ---- reminders ------------------------------------------------------------
export const REMINDER_KIND_WORDS: Record<string, string> = { care_due: "Coming up", safety: "Safety check-in", invoice_overdue: "Bill overdue" };
export const reminderKind = (k: string) => REMINDER_KIND_WORDS[k] ?? "Reminder";

// ---- calendar link --------------------------------------------------------
/** The address Google and Apple Calendar subscribe to (the calendar-feed edge function). */
export function feedUrl(supabaseUrl: string, token: string) {
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/calendar-feed?token=${encodeURIComponent(token)}`;
}
/** Apple Calendar takes webcal:// links. */
export const webcalUrl = (https: string) => https.replace(/^https?:\/\//, "webcal://");

export const GOOGLE_STEPS = [
  "Copy the link above.",
  "On a computer, open Google Calendar. Next to \"Other calendars\" on the left, click +, then \"From URL\".",
  "Paste the link and click \"Add calendar\".",
  "It can take a few hours for new dates to show up in Google Calendar. That is Google, not HorseGPT.",
];
export const APPLE_STEPS = [
  "Copy the link above.",
  "iPhone or iPad: Settings, Calendar, Accounts, Add Account, Other, \"Add Subscribed Calendar\". Paste the link and tap Next, then Save.",
  "Mac: open Calendar, choose File, \"New Calendar Subscription\", paste the link and click Subscribe.",
  "Apple Calendar checks for changes on its own. You can set how often in the same screen.",
];

/** The cron route's check: the Authorization header must be exactly "Bearer <CRON_SECRET>", and the secret must be set. */
export function cronAuthorized(header: string | null, secret: string | undefined): boolean {
  return Boolean(secret) && header === `Bearer ${secret}`;
}
