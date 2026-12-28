"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { getMe } from "@core/supabase/server";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { adminEntries } from "../data/admin-lists";
import { listKey } from "../domain/ride-lists";
import { DETAIL_CHARS, detailProblem, entryProblem, isRideList } from "../domain/list-check";
import { detailFromForm } from "../domain/list-form";

const TEXT = 2000;
const LONG = DETAIL_CHARS + 1;

/** Admin adds or changes one built-in list entry. The database checks is_admin again and writes the audit log. */
export async function saveListEntryAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await getMe())?.isAdmin) return { ok: false, message: "Only an admin can do that. Sign in again." };
    const list = str(f, "list");
    if (!isRideList(list)) return { ok: false, message: "Pick a list." };
    const label = str(f, "label", TEXT);
    const position = str(f, "position");
    const problem = entryProblem(label, position);
    if (problem) return { ok: false, message: problem };
    const made = detailFromForm(list, (k) => str(f, k, k === "json" ? LONG : TEXT));
    if (!made.ok) return made;
    const wrong = detailProblem(list, made.detail);
    if (wrong) return { ok: false, message: wrong };
    const entries = await adminEntries(list);
    if (entries.failed) return { ok: false, message: NO_SIGNAL };
    const existing = str(f, "key");
    const key = existing || listKey(label);
    if (key.length < 2) return { ok: false, message: "Give it a name with letters in it." };
    const known = entries.rows.some((e) => e.key === key);
    if (existing && !known) return { ok: false, message: "That entry is gone. Reload the page." };
    if (!existing && known) return { ok: false, message: "An entry with that name is already in this list. Change that one instead." };
    const { sb } = await db();
    const { error } = await sb.rpc("ride_list_save", {
      p_list: list, p_key: key, p_label: label, p_detail: made.detail, p_position: Number(position), p_active: f.get("active") === "on",
    });
    if (error) return { ok: false, message: savedError(error, "ride_list_save").error };
    revalidatePath("/admin/riding-lists");
    return { ok: true, message: existing ? `${label} is changed.` : `${label} is added.` };
  } catch {
    return { ok: false, message: NO_SIGNAL };
  }
}
