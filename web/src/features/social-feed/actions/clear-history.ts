"use server";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { told } from "../data/form";

export async function clearHistory(): Promise<ActionResult> {
  return told(await send("watch_history_clear", {}), "Your watch history is empty.");
}
