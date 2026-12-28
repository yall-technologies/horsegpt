import "server-only";
import { listPosts } from "@/lib/data/social";
import type { FeedPost } from "@/lib/social-card";
import type { Help } from "../domain/help";
import { askHelp } from "./ask-help";

const POSTS = 12, WORDS = 700, SMALL = 4, KEYS = 3, GROUP_POSTS = 100;
const longWords = (q: string) => [...new Set(q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter((w) => w.length >= SMALL).sort((a, b) => b.length - a.length);

/** Answers a question from members' posts this member can already see, and says which posts it came from. */
export async function answerFromPosts(question: string, group: string | null): Promise<{ help: Help; posts: FeedPost[] }> {
  const keys = longWords(question).slice(0, KEYS), found = new Map<string, FeedPost>();
  if (group) for (const p of (await listPosts({ tab: "group", ref: group, limit: GROUP_POSTS })).rows) { if (keys.some((k) => p.body.toLowerCase().includes(k))) found.set(p.id, p); }
  else for (const r of await Promise.all(keys.map((key) => listPosts({ tab: "search", key, limit: POSTS })))) r.rows.forEach((p) => found.set(p.id, p));
  const posts = [...found.values()].filter((p) => p.body).slice(0, POSTS);
  if (!posts.length) return { help: { ok: false, error: "No posts about that yet. Try other words, or ask it in a post." }, posts };
  return { help: await askHelp("answer", posts.map((p, i) => `[${i + 1}] ${p.body.slice(0, WORDS)}`).join("\n\n"), { question }), posts };
}
