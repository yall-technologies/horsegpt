"use server";
import { readLiveFlag } from "@core/policy/live-flag";
import { VIEWER_ROLES, type ViewerRole } from "../domain/viewer-roles";
import { oneOf, text } from "../domain/form";
import { bookForWrite } from "../services/book-for-write";
import { runSave } from "../services/run-save";

const LABEL_LEN = 80;

/** The code comes back once, here. Only its hash is kept. */
export async function makeViewCode(f: FormData): Promise<{ ok: boolean; message: string; code?: string }> {
  const role = oneOf(f, "role", Object.keys(VIEWER_ROLES) as ViewerRole[]);
  const label = text(f, "label", LABEL_LEN);
  if (!role || !label) return { ok: false, message: "Say who it is for: a name, and what they are to you." };
  if (!(await readLiveFlag("money_viewers"))) return { ok: false, message: "Sharing the books is switched off." };
  const book = await bookForWrite(f);
  if (!book) return { ok: false, message: "You can look at these books but not change them." };
  let code = "";
  const r = await runSave("make view code", async (sb) => {
    const made = await sb.rpc("money_viewer_code", { p_barn: book.barnId, p_role: role, p_label: label });
    code = typeof made.data === "string" ? made.data : "";
    return { error: made.error, message: "Link made." };
  });
  return r?.ok ? { ...r, code } : { ok: false, message: r?.message ?? "" };
}
