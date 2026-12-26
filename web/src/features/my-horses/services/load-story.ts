import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { getHistory } from "@/lib/data/page-people";
import { getHorseHealth } from "@/lib/data/horses";
import { historyTitle } from "@/components/people/history-list";
import { LIST } from "../config/limits";
import type { Milestone } from "../domain/milestone";
import { photoDays, seasons, type Season, type StoryItem } from "../domain/story";
import { loadMilestones } from "./load-milestones";
import { videoPage } from "../domain/horse-video";
import { loadVideos } from "./load-videos";
import { loadRuns } from "./load-runs";

export type Story = { items: StoryItem[]; milestones: Milestone[]; seasons: Season[]; failed: boolean };
type Horse = { ref: string; name: string; foaled: string | null };
const DAY = "2000-01-01".length;
// Invites, declines and other steps on the way stay in the People history. The story keeps what changed for the horse.
const CHANGED = new Set(["accepted", "left", "removed", "sold", "claimed", "lease_started", "lease_ended", "breeder_set"]);

/** Everything dated on this horse that I may see. The database leaves out health and people lines I'm not allowed. */
export async function loadStory(animalId: string, horse: Horse): Promise<Story> {
  const sb = await supabaseServer();
  const [marks, runs, care, people, photos, videos] = await Promise.all([
    loadMilestones(animalId), loadRuns(animalId), getHorseHealth(horse.ref), getHistory({ kind: "animal", ref: horse.ref }),
    loadRows<{ id: string; taken_on: string | null; created_at: string }>(sb.from("animal_photos").select("id,taken_on,created_at").eq("animal_id", animalId).limit(LIST.photos)),
    loadVideos(animalId),
  ]);
  const shown = new Map(videos.rows.flatMap((v) => (v.result_id ? [[v.result_id, v.id] as const] : [])));
  const items: StoryItem[] = [
    ...marks.rows.map((m): StoryItem => ({ id: m.id, day: m.day, kind: "milestone", label: m.kind, title: m.title, note: m.note })),
    ...runs.rows.flatMap((r): StoryItem[] => (r.day ? [{ id: r.id, day: r.day, kind: "result", label: "Result", title: r.event, note: r.text || null, ...(shown.has(r.id) ? { video: videoPage(shown.get(r.id)!) } : {}) }] : [])),
    ...care.rows.flatMap((c): StoryItem[] => (c.done_on ? [{ id: c.id, day: c.done_on, kind: "care", label: c.kind === "note" ? "Journal" : "Health", title: c.title.replace(/^./, (x) => x.toUpperCase()), note: c.note ?? null }] : [])),
    ...people.rows.filter((h) => CHANGED.has(h.action)).map((h): StoryItem => ({ id: h.id, day: h.at.slice(0, DAY), kind: "people", label: "People", title: historyTitle(h, horse.name), note: null })),
    ...videos.rows.filter((v) => !runs.rows.some((r) => r.id === v.result_id && r.day)).map((v): StoryItem => ({ id: v.id, day: v.day, kind: "photo", label: "Video", title: v.what, note: null, video: videoPage(v.id) })),
    ...photoDays(photos.rows.map((p) => ({ id: p.id, day: p.taken_on ?? p.created_at.slice(0, DAY) }))),
  ];
  if (horse.foaled) items.push({ id: "foaled", day: horse.foaled.length === DAY ? horse.foaled : `${horse.foaled}-01-01`, kind: "life", label: "Life", title: "Foaled", note: null, yearOnly: horse.foaled.length !== DAY });
  return { items, milestones: marks.rows, seasons: seasons(runs.rows), failed: [marks, runs, care, people, photos, videos].some((x) => x.state === "error") };
}
