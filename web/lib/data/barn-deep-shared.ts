import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import { barnTeam } from "./barn-team";
import { workBarn } from "./work-barn";

export const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
export const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
export const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);
export async function write(call: PromiseLike<{ data?: unknown; error: { code?: string; message?: string } | null }>, where: string): Promise<Saved> {
  const { userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await call;
  if (error) return savedError(error, where);
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, id: String((row as { id?: string } | null)?.id ?? "") };
}

/** Names of the people on a barn (empty if the member may not see the team list). */
export async function nameMap(barn: string | null): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (!barn) return m;
  const t = await barnTeam(barn);
  for (const r of t.rows) m.set(r.user_id, r.display_name);
  return m;
}
export async function myBarnId(): Promise<string | null> {
  return (await workBarn())?.id ?? null;
}
