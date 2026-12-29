import "server-only";
import { randomBytes } from "node:crypto";
import { signToken } from "@/lib/care-share";
import { numberList } from "@/lib/number-list";
import { liveText } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { db } from "@core/data/db";
import { BUCKET } from "@features/uploads-documents/server";

// Expiring care-report links (design in lib/care-share.ts). The frozen report is a CSV file in the member's own folder.
const secret = () => process.env.SUPABASE_SECRET_KEY ?? null;
export const sharingOn = () => Boolean(secret());

export type Share = { name: string; path: string; expiresAt: number };

const SECONDS_IN_HOUR = 3600, NAME_BYTES = 9, FILES_MAX = 60;
export type ShareAsk = { animalId: string; hours: number; label?: string; files?: string[]; notes?: boolean };

/** Keeps the frozen report in the member's own folder and writes the link down, so its maker can see who opened it and end it. */
export async function createShare(csv: string, ask: ShareAsk): Promise<{ ok: true; token: string; path: string; id: string } | { ok: false; error: string }> {
  const key = secret();
  if (!key) return { ok: false, error: "Share links aren't switched on yet." };
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to share." };
  if (!numberList(await liveText("health_share_choices")).includes(ask.hours)) return { ok: false, error: "Pick how long the link works from the list." };
  const expiresAt = Math.floor(Date.now() / 1000) + ask.hours * SECONDS_IN_HOUR;
  const path = `${userId}/care-share/${expiresAt}-${randomBytes(NAME_BYTES).toString("base64url")}.csv`;
  const { error } = await sb.storage.from(BUCKET).upload(path, new TextEncoder().encode(csv), { contentType: "text/csv", upsert: false });
  if (error) return { ok: false, error: "The link couldn't be made. Check your signal and try again." };
  const saved = await sb.rpc("health_share_add", {
    p_animal: ask.animalId, p_path: path, p_expires: new Date(expiresAt * 1000).toISOString(), p_label: ask.label ?? null, p_files: (ask.files ?? []).slice(0, FILES_MAX), p_notes: ask.notes ?? false,
  });
  if (saved.error) {
    console.error("createShare", saved.error.message);
    await sb.storage.from(BUCKET).remove([path]);
    const most = /HG_RATE_LIMIT: (\d+)/.exec(saved.error.message)?.[1];
    return { ok: false, error: most ? `You have ${most} links on now, which is the most. Take one back first.` : /HG_CLOSED/.test(saved.error.message) ? "Share links are switched off right now." : "The link couldn't be made. Try again." };
  }
  return { ok: true, token: signToken(path, expiresAt, key), path, id: String(saved.data) };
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
/** Ends a link: mine, or any link to a horse I own. The database decides which. The copy goes too when it is in my own folder. */
export async function revokeShare(path: string): Promise<boolean> {
  const { userId } = await db();
  if (!userId) return false;
  const sb = await supabaseServer(), mine = path.startsWith(`${userId}/care-share/`);
  const { data } = await sb.from("health_shares").select("id").eq("path", path).is("revoked_at", null).maybeSingle();
  if (data) {
    const { error } = await sb.rpc("health_share_end", { p_id: (data as { id: string }).id });
    if (error) { console.error("health_share_end", error.message); return false; }
  }
  if (!mine) return Boolean(data);
  const { error } = await sb.storage.from(BUCKET).remove([path]);
  return Boolean(data) || !error;
}
