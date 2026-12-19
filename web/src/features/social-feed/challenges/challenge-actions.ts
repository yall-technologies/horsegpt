"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { CAP_LINE, CAP_LONG, CAP_NAME, CAP_WORD, ISO_DAY, SLUG_TAIL } from "../config/caps";
import { join, leave, logDay, newChallenge, recount, setStreaks, showBadge } from "./challenge-data";

export type ChallengeState = { error?: string; done?: string };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const ymd = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const KINDS = ["posts", "checkins", "days"];

// One action for challenges, streaks and badges; "do" names the step.
export async function challengeAction(_: ChallengeState, f: FormData): Promise<ChallengeState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const c = isUuid(String(f.get("challenge") ?? "")) ? String(f.get("challenge")) : null;
  const what = String(f.get("do") ?? "");
  const r = await (async () => {
    switch (what) {
      case "join": return c ? join(c) : null;
      case "leave": return c ? leave(c, me.userId) : null;
      case "recount": return c ? recount(c) : null;
      case "log": return c ? logDay(c, ymd(text(f, "day", ISO_DAY)) ?? new Date().toISOString().slice(0, ISO_DAY), text(f, "note", CAP_LINE) || null) : null;
      case "streaks": return setStreaks(me.userId, f.get("on") === "1");
      case "badge": return isUuid(String(f.get("badge") ?? "")) ? showBadge(String(f.get("badge")), me.userId, f.get("shown") === "1") : null;
      case "new": {
        const title = text(f, "title", CAP_NAME), kind = text(f, "kind", CAP_WORD), goal = Number(f.get("goal"));
        const from = ymd(text(f, "starts_on", ISO_DAY)), to = ymd(text(f, "ends_on", ISO_DAY));
        if (!title || !KINDS.includes(kind) || !Number.isInteger(goal) || goal < 1 || !from || !to) return { ok: false as const, error: "Fill in the name, kind, goal and dates." };
        const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, CAP_WORD - SLUG_TAIL - 1)}-${crypto.randomUUID().slice(0, SLUG_TAIL)}`;
        return newChallenge({ slug, title, about: text(f, "about", CAP_LONG) || null, kind, goal, starts_on: from, ends_on: to, sponsor_name: text(f, "sponsor", CAP_NAME) || null, badge: text(f, "badge", CAP_WORD) || title.slice(0, CAP_WORD) });
      }
      default: return null;
    }
  })();
  if (!r) return { error: "Reload the page and try again." };
  if (!r.ok) return { error: r.error };
  revalidatePath("/challenges", "layout");
  return { done: what === "join" ? "You're in. Progress counts from your posts, check-ins or logged days." : "Saved." };
}
