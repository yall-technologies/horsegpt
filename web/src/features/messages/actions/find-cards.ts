"use server";
import { myHorses, searchEvents } from "@/lib/data/events";
import { findPeople } from "@/lib/data/profiles";
import { QUERY_MAX, SEARCH_MIN } from "../config/ui";
import type { Pick } from "../domain/types";

const SHOWN = 20;
const FAILED = "Search didn't work. Check your signal and try again.";
const place = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ") || undefined;

/** Horses, events and pages to share in a chat. It uses the searches these apps already have. */
export async function findCards(kind: "animal" | "profile" | "event", words: string): Promise<{ list: Pick[]; error?: string }> {
  const q = words.trim().slice(0, QUERY_MAX);
  if (kind === "animal") {
    const r = await myHorses();
    const hit = (s: string | null) => s?.toLowerCase().includes(q.toLowerCase());
    return { list: r.rows.filter((h) => !q || hit(h.name) || hit(h.barn_name)).slice(0, SHOWN).map((h) => ({ id: h.id, title: h.name, sub: h.barn_name ?? undefined })), error: r.failed ? FAILED : undefined };
  }
  if (kind === "event") {
    const r = await searchEvents({ q, from: new Date().toISOString().split("T")[0], limit: SHOWN });
    return { list: r.rows.map((e) => ({ id: e.id, title: e.name, sub: place(e.starts_on, e.city, e.state) })), error: r.failed ? FAILED : undefined };
  }
  if (q.length < SEARCH_MIN) return { list: [] };
  const { pages } = await findPeople(q);
  return { list: pages.rows.slice(0, SHOWN).map((p) => ({ id: p.id, title: p.name, sub: place(p.city, p.state) })), error: pages.state === "error" ? FAILED : undefined };
}
