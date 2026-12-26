import { TEXT } from "../config/limits.ts";

export type Milestone = { id: string; day: string; kind: string; title: string; note: string | null; pinned: boolean };
export type StoryState = { ok: boolean; message: string } | null;
type Values = { happened_on: string; kind: string; title: string; note: string | null; pinned: boolean };
export type ReadMilestone = { ok: true; values: Values } | { ok: false; message: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The kinds an admin typed with commas between them, tidied and without repeats. */
export function kindList(typed: string): string[] {
  return Array.from(new Set(typed.split(",").map((k) => k.replace(/\s+/g, " ").trim().slice(0, TEXT.kind)).filter(Boolean)));
}

export function readMilestone(form: FormData, today: string): ReadMilestone {
  const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
  const title = text("title", TEXT.title);
  const day = text("day", today.length);
  if (!title) return { ok: false, message: "Type what happened." };
  if (!DAY.test(day) || Number.isNaN(Date.parse(day))) return { ok: false, message: "Pick the day it happened." };
  if (day > today) return { ok: false, message: "Pick a day that isn't in the future." };
  return { ok: true, values: { happened_on: day, kind: text("kind", TEXT.kind) || "Other", title, note: text("note", TEXT.milestoneNote) || null, pinned: form.get("pinned") === "on" } };
}

/** The database's refusal in plain words. */
export function milestoneProblem(message: string): string {
  const most = /: (\d+) /.exec(message)?.[1];
  if (message.includes("HG_PINS_FULL")) return `Only ${most} can be pinned at once. Unpin one first.`;
  if (message.includes("HG_MILESTONES_FULL")) return `This horse already has ${most} milestones, which is the most it can have.`;
  return "It didn't save. Check your signal and try again.";
}
