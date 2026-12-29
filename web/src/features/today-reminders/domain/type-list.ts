// Reads Admin's list of reminder types: "Name: word, Name: word". The word is a care kind or an area.
import { isAreaSlug } from "../../../../lib/areas.ts";
import { kindOf } from "../../../../lib/care-kinds.ts";
import type { ReminderType } from "../data/item-types.ts";

const NAME_MAX = 60;

export function parseTypeList(text: string): ReminderType[] {
  const out = new Map<string, ReminderType>();
  for (const entry of text.split(",")) {
    const cut = entry.lastIndexOf(":");
    const name = entry.slice(0, Math.max(cut, 0)).trim(), word = entry.slice(cut + 1).trim();
    if (!name || name.length > NAME_MAX || out.has(name)) continue;
    const care = kindOf(word);
    if (care) out.set(name, { name, area: care.area, kind: care.key });
    else if (isAreaSlug(word)) out.set(name, { name, area: word, kind: "event" });
  }
  return [...out.values()];
}
