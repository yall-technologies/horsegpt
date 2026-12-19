"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { answerInvite, inviteCoauthor, setDeleted, setPinned, setStatus, vote } from "./rich-data";

export type RichState = { error?: string; done?: boolean };
const id = (f: FormData, k = "post") => { const v = String(f.get(k) ?? ""); return isUuid(v) ? v : null; };

async function run(work: (me: string) => Promise<{ ok: true } | { ok: false; error: string }>): Promise<RichState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const r = await work(me.userId);
  if (!r.ok) return { error: r.error };
  revalidatePath("/feed", "layout");
  return { done: true };
}

export async function voteAction(_: RichState, f: FormData): Promise<RichState> {
  const p = id(f);
  const opt = Number(f.get("option"));
  if (!p || !Number.isInteger(opt)) return { error: "Reload the page and try again." };
  return run(() => vote(p, opt, f.get("on") !== "0"));
}
// One form for the author's tools: pin, unpin, archive, publish a draft, delete, restore.
export async function postToolAction(_: RichState, f: FormData): Promise<RichState> {
  const p = id(f);
  if (!p) return { error: "Reload the page and try again." };
  const what = String(f.get("do") ?? "");
  return run(() =>
    what === "pin" ? setPinned(p, true) : what === "unpin" ? setPinned(p, false)
    : what === "archive" ? setStatus(p, "archived") : what === "publish" ? setStatus(p, "live")
    : what === "delete" ? setDeleted(p, true) : setDeleted(p, false));
}
export async function inviteAction(_: RichState, f: FormData): Promise<RichState> {
  const p = id(f), u = id(f, "user");
  if (!p || !u) return { error: "Pick who to invite." };
  return run(() => inviteCoauthor(p, u));
}
export async function answerInviteAction(_: RichState, f: FormData): Promise<RichState> {
  const p = id(f);
  if (!p) return { error: "Reload the page and try again." };
  return run((me) => answerInvite(p, me, f.get("yes") === "1"));
}
