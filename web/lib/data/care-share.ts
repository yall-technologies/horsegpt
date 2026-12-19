import "server-only";
import { randomBytes } from "node:crypto";
import { signToken, SHARE_DAYS } from "@/lib/care-share";
import { supabaseServer } from "@core/supabase/server";
import { db } from "@core/data/db";
import { BUCKET } from "@features/uploads-documents/server";

// Expiring care-report links (design in lib/care-share.ts). The frozen report is a CSV file in the member's own folder.
const secret = () => process.env.SUPABASE_SECRET_KEY ?? null;
export const sharingOn = () => Boolean(secret());

export type Share = { name: string; path: string; expiresAt: number };

export async function createShare(csv: string, days: number): Promise<{ ok: true; token: string; expiresAt: number } | { ok: false; error: string }> {
  const key = secret();
  if (!key) return { ok: false, error: "Share links aren't switched on yet." };
  const { userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to share." };
  if (!(SHARE_DAYS as readonly number[]).includes(days)) return { ok: false, error: "Pick 1, 7 or 30 days." };
  const expiresAt = Math.floor(Date.now() / 1000) + days * 86_400;
  const path = `${userId}/care-share/${expiresAt}-${randomBytes(9).toString("base64url")}.csv`;
  const sb = await supabaseServer();
  const { error } = await sb.storage.from(BUCKET).upload(path, new TextEncoder().encode(csv), { contentType: "text/csv", upsert: false });
  if (error) return { ok: false, error: "The link couldn't be made. Check your signal and try again." };
  return { ok: true, token: signToken(path, expiresAt, key), expiresAt };
}

/** My live links (old ones are removed as a side effect). */
export async function listShares(): Promise<Share[]> {
  const { userId } = await db();
  if (!userId) return [];
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(BUCKET).list(`${userId}/care-share`, { limit: 100 });
  const now = Math.floor(Date.now() / 1000);
  const mine = (data ?? []).map((f) => ({ name: f.name, path: `${userId}/care-share/${f.name}`, expiresAt: Number(f.name.split("-")[0]) })).filter((f) => Number.isFinite(f.expiresAt));
  const old = mine.filter((f) => f.expiresAt <= now).map((f) => f.path);
  if (old.length) await sb.storage.from(BUCKET).remove(old);
  return mine.filter((f) => f.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt);
}
export function tokenFor(path: string, expiresAt: number): string | null {
  const key = secret();
  return key ? signToken(path, expiresAt, key) : null;
}
export async function revokeShare(path: string): Promise<boolean> {
  const { userId } = await db();
  if (!userId || !path.startsWith(`${userId}/care-share/`)) return false;
  const { error } = await (await supabaseServer()).storage.from(BUCKET).remove([path]);
  return !error;
}
