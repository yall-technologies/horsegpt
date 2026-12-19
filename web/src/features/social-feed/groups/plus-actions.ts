"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { socialLimits } from "../config/limits";
import { CAP_LINE, CAP_LONG, CAP_WORD } from "../config/caps";
import { isUuid } from "../domain/social-core";
import { call } from "./groups-data";
import { addChannel, addQuestion, addRule, giveBadge, postPlus, removeItem, saveAnswers, setAutoRule, setGroupSettings, type AutoRule } from "./plus-data";

// Server actions for W37 groups plus. The database checks who may do each one.
export type PlusState = { error?: string; done?: string };
type Out = { ok: true } | { ok: false; error: string };
const s = (f: FormData, k: string, cap = CAP_LINE) => String(f.get(k) ?? "").trim().slice(0, cap);
const id = (f: FormData, k: string) => { const v = s(f, k); return isUuid(v) ? v : null; };
const BADGES = new Set(["new_member", "rising", "top_contributor", "helper", "admin_pick"]);
const TABLE = { rule: "group_rules", question: "group_questions", channel: "group_channels" } as const;

async function run(f: FormData, work: () => Promise<Out>, msg: string): Promise<PlusState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const r = await work();
  if (!r.ok) return { error: r.error };
  revalidatePath(`/groups/${s(f, "slug")}`, "layout");
  return { done: msg };
}

export async function plusPostAction(_: PlusState, f: FormData): Promise<PlusState> {
  const g = id(f, "group"), body = s(f, "body", (await socialLimits()).social_group_post_max);
  if (!g || !body) return { error: "Write something first." };
  return run(f, () => postPlus(g, body, f.get("anonymous") === "1", id(f, "channel")), "Posted.");
}
// Answer the join questions; asks to join first when I haven't yet, so the group's auto approve can act.
export async function answersAction(_: PlusState, f: FormData): Promise<PlusState> {
  const g = id(f, "group");
  if (!g) return { error: "Reload the page and try again." };
  const answers = [...f.entries()].flatMap(([k, v]) => (k.startsWith("q_") && isUuid(k.slice(2)) && String(v).trim() ? [{ question_id: k.slice(2), answer: String(v).trim().slice(0, CAP_LONG) }] : []));
  if (!answers.length) return { error: "Answer the questions first." };
  return run(f, async () => {
    if (f.get("ask") === "1") await call("group_join", { p_group: g, p_note: null });
    return saveAnswers(answers);
  }, "Thanks. The group's admins have your answers.");
}
export async function groupAdminAction(_: PlusState, f: FormData): Promise<PlusState> {
  const g = id(f, "group");
  if (!g) return { error: "Reload the page and try again." };
  const what = s(f, "do");
  const kind = s(f, "kind") as AutoRule["kind"];
  const words = s(f, "words", CAP_LONG).split(",").map((w) => w.trim().slice(0, CAP_WORD)).filter(Boolean);
  const item = id(f, "item"), user = id(f, "user"), badge = s(f, "badge");
  const table = TABLE[s(f, "table") as keyof typeof TABLE];
  return run(f, () =>
    what === "rule" ? addRule(g, s(f, "title"), s(f, "body", CAP_LONG) || null)
    : what === "question" ? addQuestion(g, s(f, "question"), f.get("required") === "1")
    : what === "channel" ? addChannel(g, s(f, "name"))
    : what === "remove" && item && table ? removeItem(table, item)
    : what === "auto" && (kind === "approve_if_answered" || kind === "hold_posts_with_words") ? setAutoRule(g, kind, f.get("enabled") === "1", words)
    : what === "settings" ? setGroupSettings(g, id(f, "parent"), f.get("anonymous") === "1")
    : what === "badge" && user && BADGES.has(badge) ? giveBadge(g, user, badge)
    : Promise.resolve({ ok: false as const, error: "Fill in the form first." }), "Saved.");
}
