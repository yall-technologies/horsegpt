"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { isHandle } from "../domain/member-handle";
import { resolveMemberRef } from "../people/handles";
import { CAP_LONG, CAP_WORD } from "../config/caps";
import {
  addNote, addToCollection, newCollection, rateNote, removeNote, save, setAiLabel, setBell, setBreaks, setQuiet, shareCollection, tick,
} from "./keep-data";

export type KeepState = { error?: string; done?: string };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const uid = (f: FormData, k: string) => (isUuid(String(f.get(k) ?? "")) ? String(f.get(k)) : null);
const mins = (f: FormData, k: string) => { const n = Number(f.get(k)); return Number.isInteger(n) && n > 0 ? n : null; };
const hhmm = (s: string) => (/^\d{2}:\d{2}$/.test(s) ? s : null);
const DONE: Record<string, string> = {
  note: "Note added. It shows once people on different sides rate it helpful.", rate: "Thanks for rating.", remove_note: "Note removed.",
  save: "Saved.", unsave: "Removed from saved.", collect: "Added to the collection.", bell: "You'll hear about every post.", unbell: "Bell off.",
  breaks: "Saved.", quiet: "Quiet hours saved.", quiet_off: "Quiet hours off.", ai_label: "Saved.", share_collection: "Shared.",
};

// One action for notes, saves, collections, bells, breaks, quiet hours and AI labels; "do" names the step.
export async function keepAction(_: KeepState, f: FormData): Promise<KeepState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const what = String(f.get("do") ?? ""), post = uid(f, "post"), note = uid(f, "note");
  const r = await (async () => {
    switch (what) {
      case "note": return post && text(f, "body", CAP_LONG) ? addNote(post, text(f, "body", CAP_LONG), text(f, "source_url", CAP_LONG) || null) : null;
      case "rate": return note ? rateNote(note, f.get("helpful") === "1") : null;
      case "remove_note": return note && me.isAdmin ? removeNote(note, me.userId) : null;
      case "save": case "unsave": return post ? save(post, what === "save", me.userId) : null;
      case "collect": {
        const c = uid(f, "collection"), name = text(f, "name", CAP_WORD);
        if (!post) return null;
        if (c) return addToCollection(c, post);
        if (!name) return null;
        const made = await newCollection(name);
        return made.ok && made.data ? addToCollection(made.data, post) : made;
      }
      case "share_collection": {
        const c = uid(f, "collection"), h = text(f, "who", CAP_LONG).split("/").filter(Boolean).at(-1) ?? "";
        const who = c && isHandle(h) ? await resolveMemberRef(h) : null;
        return c && who ? shareCollection(c, who) : null;
      }
      case "bell": case "unbell": return uid(f, "target") ? setBell(String(f.get("target")), what === "bell") : null;
      case "breaks": return setBreaks({ break_after_minutes: mins(f, "break_after"), daily_minutes: mins(f, "daily") }, me.userId);
      case "quiet": {
        const s = hhmm(text(f, "starts", CAP_WORD)), e = hhmm(text(f, "ends", CAP_WORD)), tz = text(f, "time_zone", CAP_WORD);
        return s && e && tz ? setQuiet({ starts: s, ends: e, time_zone: tz }, me.userId) : null;
      }
      case "quiet_off": return setQuiet(null, me.userId);
      case "ai_label": return post ? setAiLabel(post, f.get("on") === "1") : null;
      default: return null;
    }
  })();
  if (!r) return { error: "Fill it in, or reload the page and try again." };
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { done: DONE[what] ?? "Saved." };
}

// A minute of app time (called by the page while it is open and in view).
export async function tickAction(): Promise<number | null> {
  return (await getMe()) ? tick() : null;
}

export async function newCollectionAction(_: KeepState, f: FormData): Promise<KeepState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const name = text(f, "name", CAP_WORD);
  if (!name) return { error: "Name the collection." };
  const r = await newCollection(name);
  if (!r.ok) return { error: r.error };
  redirect(`/saved/${r.data}`);
}
