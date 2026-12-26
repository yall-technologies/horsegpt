"use server";
import { revalidatePath } from "next/cache";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseServer } from "@core/supabase/server";
import { findMembers, type FoundMember } from "@/lib/data/profiles";
import { isId } from "../domain/is-id";
import { problemIn, type PaperProblem } from "../domain/library";
import type { PaperResult } from "./paper-actions";
import { FIELD } from "../config/limits";

export type LinkMade = { ok: true; path: string; expiresAt: string } | { ok: false; why: PaperProblem | "linksOff" };
const done = (id: string) => revalidatePath(`/uploads/file/${id}`);

/** A link that opens this one file without an account, until its day. The address is shown once: only its fingerprint is kept. */
export async function makePaperLinkAction(id: string, days: number, label: string): Promise<LinkMade> {
  if (!isId(id)) return { ok: false, why: "gone" };
  if (!(await readLiveFlag("paper_links_on"))) return { ok: false, why: "linksOff" };
  const { data, error } = await (await supabaseServer()).rpc("upload_share_link", { p_upload: id, p_days: days, p_label: label.slice(0, FIELD.name) || null });
  const row = (data as { token: string; expires_at: string }[] | null)?.[0];
  if (error || !row) { console.error("[uploads] share link:", error?.message); return { ok: false, why: problemIn(error?.message) }; }
  done(id);
  return { ok: true, path: `/api/paper-share/${row.token}`, expiresAt: row.expires_at };
}

export async function sharePaperWithAction(id: string, member: string, days: number): Promise<PaperResult> {
  if (!isId(id) || !isId(member)) return { ok: false, why: "gone" };
  const { error } = await (await supabaseServer()).rpc("upload_share_member", { p_upload: id, p_member: member, p_days: days });
  if (error) { console.error("[uploads] share with member:", error.message); return { ok: false, why: problemIn(error.message) }; }
  done(id);
  return { ok: true };
}

export async function takeBackShareAction(id: string, share: string): Promise<PaperResult> {
  if (!isId(id) || !isId(share)) return { ok: false, why: "gone" };
  const { error } = await (await supabaseServer()).rpc("upload_unshare", { p_share: share });
  if (error) return { ok: false, why: problemIn(error.message) };
  done(id);
  return { ok: true };
}

export async function findPeopleToShareAction(words: string): Promise<{ failed: boolean; people: Pick<FoundMember, "user_id" | "display_name" | "handle" | "city">[] }> {
  const r = await findMembers(words.trim().slice(0, FIELD.name));
  return { failed: r.state === "error", people: r.rows.map(({ user_id, display_name, handle, city }) => ({ user_id, display_name, handle, city })) };
}
