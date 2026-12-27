"use server";
import { db } from "@core/data/db";
import { text } from "@core/forms/read";
import { paperRead } from "../services/paper-read";
import { BOXES } from "../config/cover-limits";

/** Reads a photo of a policy page into the boxes of a new policy. It never saves anything. */
export async function paperReadAction(f: FormData): Promise<{ ok: boolean; message: string; boxes?: Record<string, string>; check?: string[] }> {
  const { userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again." };
  try {
    const r = await paperRead(userId, text(f, "path", BOXES.notes));
    if (!r.boxes) return { ok: false, message: r.message };
    return { ok: true, message: "Filled in from the page. Check the boxes, then save.", boxes: r.boxes, check: r.check };
  } catch (e) {
    console.error("[insurance] paper read:", e instanceof Error ? e.message : e);
    return { ok: false, message: "I couldn't read that page. You can type it in." };
  }
}
