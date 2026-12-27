"use server";
import { editHaulPost } from "../data/haul-requests";
import { no, uuidOrNull, type FormResult } from "../domain/form";
import { refresh, readPost } from "../server/haul-shared";

export async function editHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "post");
  const read = await readPost(f);
  if (typeof read === "string") return no(read);
  if (!id) return no("That post isn't there any more.");
  const p = read.post;
  const r = await editHaulPost(id, { kind: p.kind, from_city: p.fromCity, from_state: p.fromState, to_city: p.toCity, to_state: p.toState, leave_on: p.leaveOn, spaces: p.spaces, notes: p.notes, ...read.extras });
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, id, message: "Your post is updated." };
}
