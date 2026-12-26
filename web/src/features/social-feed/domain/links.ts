export const LINK_KINDS = [{ key: "link", label: "Link" }, { key: "book", label: "Book" }, { key: "enter", label: "Enter a show" }, { key: "buy", label: "Buy" }, { key: "call", label: "Call" }] as const;
export type LinkKind = (typeof LINK_KINDS)[number]["key"];
const PHONE_SPARE = /[\s().-]/g;

/** What was typed as an address: a phone number becomes a call link, a bare web address gets its https. */
export function linkAddress(kind: string, typed: string): string {
  const t = typed.trim();
  if (kind === "call") return t.startsWith("tel:") ? t : `tel:${t.replace(PHONE_SPARE, "")}`;
  return /^[a-z]+:/i.test(t) ? t : `https://${t}`;
}
