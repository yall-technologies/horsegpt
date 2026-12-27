import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import { plainError } from "../domain/plain-error";
import type { Result } from "../domain/form";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
type Client = Awaited<ReturnType<typeof db>>["sb"];
type Answer = { error?: { message?: string } | null; message: string };

/** Runs one Money write: signed in, plain words when the database refuses, and every Money page fresh afterwards. */
export async function runSave(where: string, write: (sb: Client, userId: string) => Promise<Answer>): Promise<Result> {
  try {
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const { error, message } = await write(sb, userId);
    if (error) {
      console.error(`[money] ${where}:`, error.message);
      return { ok: false, message: plainError(error.message) };
    }
    revalidatePath("/money", "layout");
    return { ok: true, message };
  } catch (e) {
    console.error(`[money] ${where}:`, e instanceof Error ? e.message : e);
    return { ok: false, message: OFFLINE };
  }
}
