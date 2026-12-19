"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { isHandle } from "../domain/member-handle";
import { CAP_LINE, CAP_LONG, CAP_NAME, CAP_REF } from "../config/caps";
import { resolveMemberRef } from "../people/handles";
import {
  addClip, addModerator, answerInvite, ask, endRoom, invite, joinRoom, leaveRoom, markQuestion, openRoom, remind,
  sayInParty, setHand, setReplay, setRole, startParty,
} from "./plus-data";

export type PlusState = { error?: string; done?: string };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const id = (f: FormData, k: string) => (isUuid(String(f.get(k) ?? "")) ? String(f.get(k)) : null);
const QCOL = { answer: "answered_at", pin: "pinned_at", hide: "hidden_at" } as const;
// A member link (/members/<handle>) or a bare handle names who to invite.
const handleOf = (s: string) => s.split("/").filter(Boolean).at(-1) ?? "";

// One action for the live extras; "do" names the step. Paths refresh so the host and viewers see it.
export async function livePlusAction(_: PlusState, f: FormData): Promise<PlusState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const s = id(f, "stream"), room = id(f, "room"), party = id(f, "party"), q = id(f, "question"), who = id(f, "member");
  const r = await step(String(f.get("do") ?? ""), f, me.userId, { s, room, party, q, who });
  if (!r.ok) return { error: r.error };
  if (r.go) redirect(r.go);
  revalidatePath("/live", "layout");
  return { done: r.done };
}

type Ids = { s: string | null; room: string | null; party: string | null; q: string | null; who: string | null };
type Step = { ok: true; done: string; go?: string } | { ok: false; error: string };
const fix = (d: { ok: boolean; error?: string; data?: string | null }, done: string, go?: (id: string) => string): Step =>
  d.ok ? { ok: true, done, go: go && d.data ? go(d.data) : undefined } : { ok: false, error: d.error ?? "That didn't save." };
const again: Step = { ok: false, error: "Reload the page and try again." };

async function step(what: string, f: FormData, me: string, x: Ids): Promise<Step> {
  switch (what) {
    case "invite": {
      const h = handleOf(text(f, "who", CAP_REF));
      const member = isHandle(h) ? await resolveMemberRef(h) : null;
      if (!x.s || !member) return { ok: false, error: "Paste their member page link." };
      return fix(await invite(x.s, member, f.get("role") === "guest" ? "guest" : "cohost"), "Invite sent.");
    }
    case "accept": case "decline": return x.s ? fix(await answerInvite(x.s, me, what === "accept"), what === "accept" ? "You're a co-host." : "Declined.") : again;
    case "mod": return x.s && x.who ? fix(await addModerator(x.s, x.who), "Moderator added.") : again;
    case "remind": case "unremind": return x.s ? fix(await remind(x.s, what === "remind", me), what === "remind" ? "We'll remind you when it starts." : "Reminder off.") : again;
    case "ask": {
      const body = text(f, "body", CAP_LINE);
      return x.s && body ? fix(await ask(x.s, body), "Question sent.") : { ok: false, error: "Type your question." };
    }
    case "answer": case "pin": case "hide": return x.q ? fix(await markQuestion(x.q, QCOL[what], f.get("off") !== "1"), "Saved.") : again;
    case "clip": {
      const a = Number(f.get("start_s")), b = Number(f.get("end_s")), title = text(f, "title", CAP_NAME);
      return x.s && title && Number.isInteger(a) && Number.isInteger(b) && b > a ? fix(await addClip(x.s, title, a, b), "Clip saved.") : { ok: false, error: "Name the clip and give a start before its end." };
    }
    case "replay": {
      const url = text(f, "replay_url", CAP_LONG);
      return x.s ? fix(await setReplay(x.s, url || null), url ? "Replay saved." : "Replay removed.") : again;
    }
    case "room": {
      const title = text(f, "title", CAP_NAME);
      if (!title) return { ok: false, error: "Give the room a name." };
      const made = await openRoom(title, text(f, "about", CAP_LONG) || null);
      if (made.ok && made.data) await joinRoom(made.data);
      return fix(made, "Room open.", (rid) => `/live/rooms/${rid}`);
    }
    case "join": return x.room ? fix(await joinRoom(x.room), "You're in.") : again;
    case "leave": return x.room ? fix(await leaveRoom(x.room, me), "You left.") : again;
    case "hand": case "lower": return x.room ? fix(await setHand(x.room, me, what === "hand"), what === "hand" ? "Hand raised." : "Hand down.") : again;
    case "speaker": case "listener": return x.room && x.who ? fix(await setRole(x.room, x.who, what), "Saved.") : again;
    case "end_room": return x.room ? fix(await endRoom(x.room), "Room ended.") : again;
    case "party": {
      const title = text(f, "title", CAP_NAME);
      if (!title || (!x.s && !id(f, "video"))) return { ok: false, error: "Name it and pick what to watch." };
      return fix(await startParty(title, x.s, id(f, "video")), "Watch party started.", (pid) => `/live/together/${pid}`);
    }
    case "say": {
      const body = text(f, "body", CAP_LINE);
      return x.party && body ? fix(await sayInParty(x.party, body), "Sent.") : { ok: false, error: "Type something first." };
    }
    default: return again;
  }
}
