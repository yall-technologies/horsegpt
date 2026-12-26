import type { Option } from "./spec.ts";

// Admin keeps each pick list as one line of text: "key: Name; key: Name". Read once, the same way everywhere.
export type ListRow = { key: string; label: string; extra: string };
const KEY = /^[a-z][a-z0-9_]{0,39}$/;

/** "key: Name" pairs. "key=extra: Name" and "key: Name = extra" both keep the part beside the equals sign. */
export function readList(text: string): ListRow[] {
  const out: ListRow[] = [];
  for (const part of text.split(";")) {
    const at = part.indexOf(":");
    if (at < 1) continue;
    const [key = "", before = ""] = part.slice(0, at).split("=").map((x) => x.trim());
    const [label = "", after = ""] = part.slice(at + 1).split("=").map((x) => x.trim());
    if (KEY.test(key) && label && !out.some((r) => r.key === key)) out.push({ key, label, extra: before || after });
  }
  return out;
}
export const asOptions = (rows: readonly ListRow[]): Option[] => rows.map((r) => ({ value: r.key, label: r.label }));
export const commaKeys = (text: string): string[] => text.split(",").map((x) => x.trim()).filter((x) => KEY.test(x));
/** The name for a key; a key Admin has since removed still reads as words. */
export const labelOf = (options: readonly Option[] | undefined, key: string | null | undefined): string => {
  if (!key) return "";
  const words = options?.find((o) => o.value === key)?.label ?? key.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};
