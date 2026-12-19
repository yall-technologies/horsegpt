"use server";
import { safetyTool } from "../services/safety-tool";

// One time-in-Messages tick from the open screen (for parent insights). The database keeps it only for members with
// a linked parent and caps each tick.
export async function timeAction(kind: "chats" | "groups" | "calls", seconds: number) {
  if (!["chats", "groups", "calls"].includes(kind) || !Number.isFinite(seconds)) return;
  await safetyTool("time", { kind, seconds: Math.round(seconds) });
}
