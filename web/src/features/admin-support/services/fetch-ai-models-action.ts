"use server";
import { isAdminNow } from "../server/admin";
import { listAccountModels, type ModelList } from "@core/ai";
import { accountSeat } from "./ai-account-seat";

/** Admin "Fetch models": the account's live model list (SSRF-checked, no redirects). The key never leaves the server. */
export async function fetchAiModelsAction(account: string): Promise<ModelList> {
  if (!(await isAdminNow())) return { ok: false, reason: "Only an admin can do that. Sign in again." };
  const seat = await accountSeat(account);
  return "reason" in seat ? { ok: false, reason: seat.reason } : listAccountModels(seat.base_url, seat.key);
}
