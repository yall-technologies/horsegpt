"use server";
import { callName, listHorses } from "@/lib/data/care";
import { getHaulPost } from "@/lib/data/travel";
import { HAUL_MAX } from "../components/haul-limits";
import { sendHaulRequest, type AskHorse } from "../data/haul-requests";
import { no, centsIn, numberIn, text, textOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/haul-shared";

async function askedHorses(f: FormData): Promise<AskHorse[] | string> {
  const picked = f.getAll("horse").map(String);
  const mine = picked.length ? (await listHorses()).rows : [];
  const notes = (suffix: string) => ({ feed: textOrNull(f, `feed_${suffix}`, HAUL_MAX.horseNote), care: textOrNull(f, `care_${suffix}`, HAUL_MAX.horseNote) });
  const out: AskHorse[] = [];
  for (const id of picked) {
    const horse = mine.find((h) => h.id === id);
    if (!horse) return "One of those horses isn't on your list any more.";
    out.push({ animal_id: id, name: callName(horse), ...notes(id) });
  }
  const other = text(f, "other", HAUL_MAX.horseName);
  if (other) out.push({ animal_id: null, name: other, ...notes("other") });
  return out.length ? out : "Pick a horse, or type its name.";
}
export async function sendRequestAction(_: FormResult, f: FormData): Promise<FormResult> {
  const post = await getHaulPost(text(f, "post"));
  if (!post || post.status !== "open") return no("That post is closed or gone.");
  const offer = post.kind === "need_ride";
  const price = offer ? centsIn(f, "price") : null;
  const count = offer ? numberIn(f, "count", 1, HAUL_MAX.horses) : null;
  if (price === "bad" || (offer && price === null)) return no("Put in your price. Use 0 if you'd do it for free.");
  if (count === "bad") return no(`Horses is a number from 1 to ${HAUL_MAX.horses}.`);
  const horses = offer ? [] : await askedHorses(f);
  if (typeof horses === "string") return no(horses);
  const r = await sendHaulRequest(post.id, {
    horses, count, quoteCents: price, message: textOrNull(f, "message", HAUL_MAX.message),
    pickup: textOrNull(f, "pickup", HAUL_MAX.place), dropoff: textOrNull(f, "dropoff", HAUL_MAX.place),
  });
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, id: r.id, message: offer ? `Your offer went to ${post.authorName}.` : `Your request went to ${post.authorName}.` };
}
