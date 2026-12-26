"use server";
import type { FormState } from "../components/reason-form";
import { plainRefusal } from "../domain/plain-refusal";
import { parseRefundLimit } from "../domain/staff-people";
import { memberIdByNo } from "../server/admin";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

/** Adds somebody to staff, or changes a role or refund limit. The database allows only the Owner. */
export async function staffPersonSaveAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const no = String(f.get("member_no") ?? "").trim().replace(/^#/, "");
  const role = String(f.get("role") ?? "");
  if (!/^\d{1,12}$/.test(no)) return { error: "Type their member number, like 12." };
  if (role !== "owner" && role !== "helper") return { error: "Pick Owner or helper." };
  const limit = role === "owner" ? { cents: null } : parseRefundLimit(String(f.get("refund") ?? ""));
  if ("error" in limit) return limit;
  if (!(await memberIdByNo(Number(no)))) return { error: `No member has number #${no}.` };
  const saved = await staffSave("admin_staff_save", { p_member_no: Number(no), p_role: role, p_refund_limit_cents: limit.cents, p_reason: r.reason },
    { path: "/admin/staff", done: "Saved. It is in the audit log." });
  return saved.error === plainRefusal("HG_NOT_FOUND") ? { error: "That account isn't active, so it can't be on staff." } : saved;
}
