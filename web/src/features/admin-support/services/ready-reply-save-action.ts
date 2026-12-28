"use server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";
import { isId } from "../domain/desk-view";

const TITLE_MAX = 120;
const BODY_MAX = 4000;

/** Adds, changes or removes a ready-made reply. The database takes an empty body as "remove". */
export async function saveReadyReplyAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const id = String(f.get("id") ?? "");
  const remove = f.get("action") === "remove";
  const title = String(f.get("title") ?? "").trim();
  const body = remove ? "" : String(f.get("body") ?? "").trim();
  if ((id && !isId(id)) || (remove && !id)) return { error: "Reload the page and try again." };
  if (!remove && (title.length < 2 || title.length > TITLE_MAX)) return { error: `Give it a title of 2 to ${TITLE_MAX} letters.` };
  if (!remove && (body.length < 2 || body.length > BODY_MAX)) return { error: "Write a reply of 2 to 4,000 letters." };
  return staffSave("admin_reply_save", { p_id: id || null, p_title: title, p_body: body, p_reason: r.reason },
    { path: "/admin/support-replies", done: remove ? "Saved. The reply is off the list." : "Saved." });
}
