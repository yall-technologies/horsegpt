import type { AlertKind } from "./alert.ts";

export type TagAlert = { kind: AlertKind; seen_on: string; place: string; details: string | null };
/** What a scanned tag shows. Only what the owner picked is in here. */
export type TagView = {
  name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; markings: string | null;
  note: string | null; photo: string | null; contacts: { name: string; relation: string | null; phone: string }[]; vets: { name: string; phone: string | null }[]; alert: TagAlert | null;
};

const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;
/** A tag's code as it stands in the address, or null when it can't be one. */
export const tagToken = (typed: unknown): string | null => (typeof typed === "string" && TOKEN.test(typed) ? typed : null);

export const tagPage = (token: string) => `/tag/${token}`;
/** "Bay Quarter Horse mare, foaled 2015", from whatever is known. */
export const looksLike = (h: Pick<TagView, "color" | "breed" | "sex" | "foal_year">): string =>
  [[h.color, h.breed, h.sex === "unknown" ? null : h.sex?.toLowerCase()].filter(Boolean).join(" "), h.foal_year && `foaled ${h.foal_year}`].filter(Boolean).join(", ");
export const callLink = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;
