// Page button kinds and how each one opens (W38). Shared by the page panel and the manage form.
export const BUTTON_KINDS = ["call", "text", "email", "website", "book", "shop", "message", "directions", "donate"] as const;
export type ButtonKind = (typeof BUTTON_KINDS)[number];
export const BUTTON_LABEL: Record<ButtonKind, string> = {
  call: "Call", text: "Text", email: "Email", website: "Website", book: "Book", shop: "Shop", message: "Message", directions: "Directions", donate: "Donate",
};
// A safe link for a button: phone and mail schemes for those kinds, https for the rest, a maps search for directions.
export function buttonHref(kind: string, target: string | null): string | null {
  const t = (target ?? "").trim();
  if (!t) return null;
  if (kind === "call") return `tel:${t.replace(/[^\d+]/g, "")}`;
  if (kind === "text") return `sms:${t.replace(/[^\d+]/g, "")}`;
  if (kind === "email") return /^[^@\s]+@[^@\s]+$/.test(t) ? `mailto:${t}` : null;
  if (kind === "directions") return `https://www.openstreetmap.org/search?query=${encodeURIComponent(t)}`;
  if (kind === "message") return t.startsWith("/") ? t : null;
  return /^https:\/\//.test(t) ? t : null;
}
