import { ageText } from "../../../../lib/stock-use.ts";
import type { Animal } from "./types.ts";
import { byTag, isHere, kindOf, sexOf, usedFor } from "./words.ts";

/** One line under a tag: what it is, its color, what it's for and its age. */
export const animalLine = (a: Animal, today: string) => [a.name, sexOf(a) ?? kindOf(a), a.color, usedFor(a), ageText(a.born_on, today)].filter(Boolean).join(" · ");
/** Animals as the picker takes them, in tag order: only those still here. */
export const pickRows = (rows: Animal[], today: string) => rows.filter(isHere).sort(byTag).map((a) => ({ id: a.id, tag: a.tag, line: animalLine(a, today) }));
