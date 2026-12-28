"use server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

const APP_KEY = /^app_[a-z_]{2,60}$/;
const ALL = 100;

/** Who an app is on for: a share of members, some roles, some plans. */
export async function appAudienceAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const key = String(f.get("key") ?? "");
  const percent = Number(f.get("percent"));
  if (!APP_KEY.test(key)) return { error: "Reload the page and try again." };
  if (!Number.isInteger(percent) || percent < 1 || percent > ALL) return { error: "Type a share from 1 to 100." };
  const list = (name: string) => f.getAll(name).map(String).filter(Boolean);
  return staffSave("admin_switch_audience", { p_key: key, p_percent: percent, p_roles: list("roles"), p_plans: list("plans"), p_reason: r.reason },
    { path: "/admin/settings", done: "Saved. It works on the next page a member opens." });
}
