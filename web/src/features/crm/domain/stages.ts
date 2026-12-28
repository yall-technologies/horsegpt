import { nameOf, type Choice } from "@core/desk/choices";

export const STAGES: readonly Choice[] = [{ code: "new", name: "New" }, { code: "talking", name: "Talking" }, { code: "customer", name: "Customer" }, { code: "past", name: "Past" }];
export const NOTE_KINDS: readonly Choice[] = [{ code: "note", name: "Note" }, { code: "call", name: "Call" }, { code: "visit", name: "Visit" }, { code: "sale", name: "Sale" }];
export const isStage = (v: string | undefined): v is string => STAGES.some((s) => s.code === v);
export const stageName = (code: string): string => nameOf(STAGES, code);
export const noteKindName = (code: string): string => (code === "stage" ? "Stage changed" : nameOf(NOTE_KINDS, code));
/** A stage change is saved as "old > new". */
export function noteWords(kind: string, body: string): string {
  if (kind !== "stage") return body;
  const [from = "", to = ""] = body.split(" > ");
  return `Moved from ${stageName(from)} to ${stageName(to)}`;
}
