import "server-only";
import { db, loaded, notBuiltYet, NOT_READY, type Loaded, type Saved } from "@core/data/db";
import { travelError } from "../domain/error-words";

// Every read and write of this app goes through these, so signed-out, not-there-yet and refused all come back the same way.
type Err = { code?: string; message?: string } | null;
export type Client = Awaited<ReturnType<typeof db>>["sb"];
export const SIGN_IN = { ok: false, error: "Sign in again to save." } as const;

export async function readRows<T>(where: string, ask: (sb: Client, userId: string) => PromiseLike<{ data: unknown; error: Err }>): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await ask(sb, userId);
  return loaded((Array.isArray(data) ? data : data ? [data] : []) as T[], error, where);
}

export async function save(where: string, run: (sb: Client, userId: string) => PromiseLike<{ data?: unknown; error: Err }>): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await run(sb, userId);
  if (error) {
    console.error(`[travel] ${where}:`, error.message ?? error);
    return { ok: false, error: notBuiltYet(error) ? NOT_READY : travelError(error.message) };
  }
  if (Array.isArray(data) && data.length === 0) return { ok: false, error: "That isn't there any more, or you can't change it." };
  const row = Array.isArray(data) ? (data[0] as { id?: string }) : (data as { id?: string } | string | null | undefined);
  return { ok: true, id: typeof row === "string" ? row : row?.id ?? "" };
}
