"use server";
import type { FormState } from "../components/reason-form";
import { isRowId } from "../domain/hidden-reason";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

export async function secondLookDecideAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const id = String(f.get("id") ?? "");
  const choice = String(f.get("action") ?? "");
  if (!isRowId(id) || (choice !== "put_back" && choice !== "keep")) return { error: "Reload the page and try again." };
  const back = choice === "put_back";
  return staffSave("admin_second_look_decide", { p_id: id, p_put_back: back, p_answer: r.reason },
    { path: "/admin/second-looks", done: back ? "Saved. It is back up and the member was told." : "Saved. It stays hidden and the member was told." });
}
