"use server";
import { revalidatePath } from "next/cache";
import { runWrite } from "../services/run-write";
import { UUID, str, type FormResult } from "../domain/form";

const NOTE_MAX = 500;
/** Opens one run to a coach, picked by name (their public handle), also when the run is on Only me. */
export async function inviteCoachAction(_: FormResult, f: FormData): Promise<FormResult> {
  const logId = str(f, "log"), handle = str(f, "coach_handle").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!UUID.test(logId)) return { ok: false, message: "That run isn't available to you." };
  if (!handle) return { ok: false, message: "Search for your coach by name and tap them." };
  const r = await runWrite<string>("coaching_share_handle", { p_log: logId, p_handle: handle, p_note: str(f, "note", NOTE_MAX) || null });
  if (!r.ok) return { ok: false, message: "That coach couldn't be added. Check the name, and that you haven't blocked each other." };
  revalidatePath(`/video/${logId}`);
  return { ok: true, message: "They can watch this run and comment on it now." };
}
