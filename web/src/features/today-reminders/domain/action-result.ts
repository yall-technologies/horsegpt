// What every button and form gets back, in plain words. Pure.
import type { Fields } from "./item-form.ts";
import { clip, isUuid } from "./reminder-parse.ts";

/** One date: the item, and the day it was planned for. */
export type Undo = { id: string; at: string | null };
export type ActionResult = { ok: boolean; message: string };
export type DoneResult = ActionResult & { undo?: Undo };
export type SavedItem = ActionResult & { id?: string; at?: string };
export const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
export const LOST: ActionResult = { ok: false, message: OFFLINE };
export const GONE: ActionResult = { ok: false, message: "That item is gone. Reload the page." };
const AT_MAX = 40;

/** Which date a form is about. null: not a real one. */
export function targetOf(f: Fields): Undo | null {
  const id = clip(String(f.get("id") ?? ""), AT_MAX), at = clip(String(f.get("at") ?? ""), AT_MAX);
  if (!isUuid(id) || (at && Number.isNaN(Date.parse(at)))) return null;
  return { id, at: at || null };
}
