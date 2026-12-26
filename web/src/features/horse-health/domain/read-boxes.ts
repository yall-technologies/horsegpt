import { CARE_FIELDS, isCareField, type CareField } from "../../../../lib/care-fields.ts";
import type { CareKind } from "../../../../lib/care-kinds.ts";

// Reads the boxes of a record form, once, for a new record and for a change to an old one.
export const BOX_LETTERS = 200, NOTE_LETTERS = 2000;
const SPOTS_MOST = 30;
const YMD = /^\d{4}-\d\d-\d\d$/;
export type Boxes = Partial<Record<Exclude<CareField, "spots">, string>> & { spots?: string[] };

const clean = (v: FormDataEntryValue | null, letters: number) => String(v ?? "").trim().slice(0, letters);

/** Only boxes the form had. An empty one comes back as null, so a change can clear it. */
export function readBoxes(f: FormData, fields: readonly CareField[]): Record<string, string | string[] | null> {
  const out: Record<string, string | string[] | null> = {};
  for (const key of fields) {
    const spec = CARE_FIELDS[key];
    if (spec.type === "spots") {
      const spots = [...new Set(f.getAll(key).map(String).filter((s) => /^[a-z][a-z0-9_]*$/.test(s)))].slice(0, SPOTS_MOST);
      out[key] = spots.length ? spots : null;
      continue;
    }
    if (!f.has(key)) continue;
    const v = clean(f.get(key), key === "findings" ? NOTE_LETTERS : BOX_LETTERS);
    const fits = spec.type === "date" ? YMD.test(v) : spec.type === "choice" ? spec.choices.some((c) => c.value === v) : true;
    out[key] = v && fits ? v : null;
  }
  return out;
}

/** The same boxes for a new record: only the ones with something in them. */
export const filledBoxes = (f: FormData, fields: readonly CareField[]) => Object.fromEntries(Object.entries(readBoxes(f, fields)).filter(([, v]) => v !== null)) as Boxes;

/** A kind's boxes, with the notes box every record has. */
export const boxesOf = (kind: CareKind | null): CareField[] => [...new Set<CareField>([...(kind?.fields ?? []).filter(isCareField), "findings"])];
