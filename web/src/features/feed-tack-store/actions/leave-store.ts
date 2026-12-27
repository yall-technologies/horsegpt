"use server";
import { type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function leaveStore(): Promise<FormResult> {
  return after(await change("store_pick", { p_shop: null, p_shown: null }), "You have no store picked now.");
}
