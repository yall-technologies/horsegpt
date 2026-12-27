import type { PaperKind, PaperMark, Terms, Worker } from "../services/rows";

type Who = Pick<Worker, "worker_type">;
/** Which papers on the Admin list this person needs. Anybody who isn't an employee, a vet or a farrier too, goes by the contractor papers. */
export function papersFor(kinds: PaperKind[], w: Who, t: Pick<Terms, "h2a" | "student"> | undefined, young: boolean): PaperKind[] {
  const is: Record<string, boolean> = { everyone: true, employee: w.worker_type === "employee", contractor: w.worker_type !== "employee", h2a: Boolean(t?.h2a), student: Boolean(t?.student), under_18: young };
  return kinds.filter((k) => is[k.who]);
}
export type PaperState = "missing" | "over" | "soon" | "ok";
/** Where one paper stands today. `until` is the last day that still counts as soon. */
export function paperState(mark: Pick<PaperMark, "runs_out_on"> | undefined, today: string, until: string): PaperState {
  if (!mark) return "missing";
  if (!mark.runs_out_on) return "ok";
  return mark.runs_out_on < today ? "over" : mark.runs_out_on <= until ? "soon" : "ok";
}
