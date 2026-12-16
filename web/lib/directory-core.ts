// Shared (client-safe) pieces of the business directory.

export const DIRECTORY_KINDS = ["farm", "business", "trainer", "organization", "event"] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

export const DIRECTORY_KIND_LABEL: Record<DirectoryKind, string> = {
  farm: "Farms, ranches and stables",
  business: "Stores and services",
  trainer: "Trainers and riding schools",
  organization: "Clubs and associations",
  event: "Rodeos and event grounds",
};

// The only fields a directory page ever shows. No phone, email, street address or people.
export type Listing = {
  listing_id: string;
  slug: string;
  name: string;
  type_label: string | null;
  page_kind: DirectoryKind;
  disciplines: string[];
  city: string | null;
  state: string | null;
  website: string | null;
};

export const LINK_ROLES = ["rides_for", "trains_with", "boards_at", "works_for", "customer", "other"] as const;
export type LinkRole = (typeof LINK_ROLES)[number];
export const LINK_ROLE_LABEL: Record<LinkRole, string> = {
  rides_for: "I ride for them",
  trains_with: "I train with them",
  boards_at: "My horse boards here",
  works_for: "I work for them",
  customer: "I'm a customer",
  other: "Something else",
};
export const LINK_ROLE_COUNT: Record<LinkRole, string> = {
  rides_for: "ride for them",
  trains_with: "train with them",
  boards_at: "board here",
  works_for: "work here",
  customer: "are customers",
  other: "are connected",
};

export const HORSE_TIE_ROLES = [
  ["lives_at", "Lives here"],
  ["trainer", "Trained here"],
  ["breeder", "Bred here"],
  ["standing_location", "Stands at stud here"],
  ["other", "Something else"],
] as const;

export function isLinkRole(v: string): v is LinkRole {
  return (LINK_ROLES as readonly string[]).includes(v);
}

// A website link that is safe to show: http(s) only, no spaces or credentials.
export function safeWebsite(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function websiteLabel(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + (u.pathname !== "/" ? u.pathname : "")).replace(/\/$/, "").slice(0, 60);
  } catch {
    return url.slice(0, 60);
  }
}

export function directoryHref(p: { q?: string; state?: string | null; kind?: string | null; discipline?: string | null; page?: number }) {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.state) s.set("state", p.state);
  if (p.kind) s.set("kind", p.kind);
  if (p.discipline) s.set("discipline", p.discipline);
  if (p.page) s.set("page", String(p.page));
  const qs = s.toString();
  return `/directory${qs ? `?${qs}` : ""}`;
}

export const CLAIM_MESSAGES: Record<string, { text: string; error?: boolean }> = {
  approved: { text: "Done. Your phone matched the number listed for this business, so the page is yours now." },
  pending: { text: "Claim sent. Your phone isn't one of the numbers listed for this business, so HorseGPT staff will check it. You'll get a notification." },
  phone_needed: { text: "Add and confirm your cell phone first (we text you a code). Then come back and claim.", error: true },
  already_claimed: { text: "This business already has an owner. Ask to be added instead.", error: true },
  claim_open: { text: "You already have a claim waiting on this business.", error: true },
  limit: { text: "That's the limit for today (5 claims). Try again tomorrow.", error: true },
  link_sent: { text: "Sent. It shows on the business page once the business says yes." },
  link_removed: { text: "Removed." },
  tie_sent: { text: "Sent. Your horse shows on the business page once the business says yes." },
  not_ready: { text: "This isn't switched on yet. Try again soon.", error: true },
  failed: { text: "That didn't go through. Check your signal and try again.", error: true },
  bad_invite: { text: "That claim link is used up or expired. You can still claim from the business page.", error: true },
};
