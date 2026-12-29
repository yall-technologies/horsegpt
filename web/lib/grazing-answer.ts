// What the "Is it safe to graze now?" box may say. It stays quiet until the two facts that decide it are filled in,
// and it never answers while anything else on the page says to call the vet,
// or while the saved foot checks that could say so didn't load. Pure logic: browser and unit tests.
import { grazingRisk, type GrazeInput, type GrazeRisk } from "./laminitis.ts";

/** The box as the member filled it in. Low and hour are text, and empty until they are picked. */
export type GrazeForm = { low: string; hour: string } & Pick<GrazeInput, "sunny" | "hardFreeze" | "drought" | "newGrowth">;
export const EMPTY_GRAZE_FORM: GrazeForm = { low: "", hour: "", sunny: true, hardFreeze: false, drought: false, newGrowth: false };

export type GrazeAnswer = { say: "vet" } | { say: "unread" } | { say: "ask" } | { say: "risk"; risk: GrazeRisk };

const numberIn = (text: string) => (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null);

export function grazeAnswer(form: GrazeForm, month: number, callVet: boolean, feetRead = true): GrazeAnswer {
  if (callVet) return { say: "vet" };
  if (!feetRead) return { say: "unread" };
  const { low, hour, ...grass } = form, lowF = numberIn(low), at = numberIn(hour);
  if (lowF === null || at === null) return { say: "ask" };
  return { say: "risk", risk: grazingRisk({ ...grass, month, lowF, hour: at }) };
}
