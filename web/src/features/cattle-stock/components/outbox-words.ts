import { isYmd, longDate } from "@/lib/care-dates";
import { headWords } from "../domain/form";
import type { Kept, KeepKind } from "../domain/outbox";

const NAMES: Record<KeepKind, string> = { use: "Use log", care: "Care log", weight: "Weights", note: "Health note", check: "Head check" };

/** What a kept line was, so a person can tell which one it is and write it down again. */
export function keptWords(line: Kept): string {
  const get = (k: string) => line.fields.find(([name]) => name === k)?.[1]?.trim() ?? "";
  const day = get("day"), rows = get("rows").split("\n").filter(Boolean).length, picked = get("ids").split(",").filter(Boolean).length;
  const runs = get("runs"), many = rows || picked;
  return [NAMES[line.kind], runs ? `${runs} ${runs === "1" ? "run" : "runs"}` : "", get("kind_typed") || get("kind"), get("product"), get("what"), get("note"),
    get("lb") ? `${get("lb")} lb` : "", many ? headWords(many) : get("herd") ? "a whole herd" : "", isYmd(day) ? longDate(day) : ""].filter(Boolean).join(" · ");
}
