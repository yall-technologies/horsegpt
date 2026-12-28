"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { PRO_WORDS } from "../domain/words";

export async function sendVisit(_: DeskResult, f: FormData): Promise<DeskResult> {
  const visit = id(f, "visit");
  if (!visit) return STALE;
  const r = await send<string>("pro_visit_send", { p_visit: visit }, PRO_WORDS);
  return told(r, r.ok && r.data === "yes" ? "It's on their horse now." : "Asked the owner. It goes on their horse when they say yes.", "/pro");
}
