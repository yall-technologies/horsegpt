"use server";
import { addRig } from "../data/rigs";
import { text, type FormResult } from "../domain/form";
import { isKey } from "../domain/words";
import { KIND_WORDS } from "../domain/rig-words";
import { refresh } from "../server/rigs-shared";

const NAME_MAX = 80;
export async function addRigAction(_: FormResult, f: FormData): Promise<FormResult> {
  const kind = text(f, "kind");
  const name = text(f, "name", NAME_MAX);
  if (!isKey(KIND_WORDS, kind)) return { ok: false, message: "Pick trailer or truck." };
  if (!name) return { ok: false, message: "Give it a name you'll know it by." };
  const r = await addRig(kind, name);
  if (!r.ok) return { ok: false, message: r.error };
  refresh();
  return { ok: true, message: `Added ${name}. Open it to put in its weights and upkeep.`, id: r.id };
}
