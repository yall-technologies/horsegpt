"use server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

const MINUTES = { min: 5, max: 43_200 };
const PER_MINUTE = { min: 1, max: 600 };

const whole = (v: FormDataEntryValue | null, range: { min: number; max: number }) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n >= range.min && n <= range.max ? n : null;
};

export async function sourceSetAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const kind = String(f.get("kind") ?? "");
  const id = String(f.get("id") ?? "");
  const what = String(f.get("action") ?? "");
  if ((kind !== "puller" && kind !== "source") || !id) return { error: "That source isn't here anymore. Reload the page." };
  let change: Record<string, boolean | number>;
  if (what === "stop" || what === "start") change = { running: what === "start" };
  else if (kind === "source") change = { shown: f.get("shown") === "on", ai_reads: f.get("ai_reads") === "on" };
  else {
    const minutes = whole(f.get("minutes_between"), MINUTES);
    const rate = whole(f.get("a_minute"), PER_MINUTE);
    if (minutes === null) return { error: "Minutes between pulls must be a whole number from 5 to 43,200 (30 days)." };
    if (rate === null) return { error: "Requests a minute must be a whole number from 1 to 600." };
    change = { minutes_between: minutes, a_minute: rate };
  }
  const done = what === "stop" ? "Stopped." : what === "start" ? "Started." : "Saved.";
  return staffSave("admin_source_set", { p_kind: kind, p_id: id, p_change: change, p_reason: r.reason }, { path: "/admin/sources", done });
}
