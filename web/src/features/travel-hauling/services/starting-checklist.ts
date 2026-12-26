import "server-only";
import { getTrip } from "@/lib/data/travel";
import { readChecklist, standardChecklist, type CheckItem } from "@/lib/travel/trip";
import { packingLists } from "../data/packing-lists";
import { starterPackingList } from "../data/settings";
import { text } from "../domain/form";

const COPY = "copy:";
const fresh = (labels: string[]) => readChecklist(labels.map((label) => ({ label })));

/** A new trip's checklist: a copied trip's, one of their saved lists, or the usual one. */
export async function startingChecklist(f: FormData): Promise<CheckItem[]> {
  const pick = text(f, "list");
  try {
    if (pick.startsWith(COPY)) {
      const from = await getTrip(pick.slice(COPY.length));
      if (from?.checklist.length) return fresh(from.checklist.map((i) => i.label));
    } else if (pick) {
      const list = (await packingLists()).rows.find((l) => l.id === pick);
      if (list) return fresh(list.items);
    }
    const usual = fresh(await starterPackingList());
    return usual.length ? usual : standardChecklist();
  } catch (e) {
    console.error("[travel] startingChecklist:", e instanceof Error ? e.message : e);
    return standardChecklist();
  }
}
