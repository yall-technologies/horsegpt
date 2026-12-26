import type { ReviewKind } from "./kinds";

// Each call to the AI starts with a fixed marker line so logs (and the test stand-in in scripts/mock-services.mjs) can tell the
// tasks apart. The instructions themselves are rows in the database (look.*, video.*), edited on the admin panel.
export type VideoTask = ReviewKind | "notes" | "frame";
export const marker = (task: VideoTask) => `[HorseGPT vision task: ${task}]`;
/** The words the instructions leave to the app. */
export const PROMPT_WORDS = { pelvis: "pelvic drop", reader: "owner" };

// Safety net for gait checks: the model must never tell an owner the horse is sound.
const SOUND = /\b(?:is|looks|appears|seems|moving|moves|is moving)\s+(?:completely\s+|perfectly\s+|totally\s+|100%\s+)?sound\b|\bno\s+(?:sign|signs)\s+of\s+lameness\b|\bnot\s+lame\b/gi;
export function noSoundClaims<T>(value: T): T {
  if (typeof value === "string") return value.replace(SOUND, "showed nothing obvious in these frames") as T;
  if (Array.isArray(value)) return value.map(noSoundClaims) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, noSoundClaims(v)])) as T;
  return value;
}
