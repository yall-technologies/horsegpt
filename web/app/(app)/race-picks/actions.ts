"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { addCard, addEntry, deleteCard, deleteEntry, deletePick, enterResults, getCard, savePick, setScratched } from "@/lib/data/racing";
import { cleanOdds, parseRaceCsv } from "@/lib/race-picks";
import { isYmd } from "@/lib/care-dates";

// Every write from the race-picks screens. Plain-words results for the form to show and read out.
export type FormResult = { ok: boolean; message: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);
const SURFACES = ["dirt", "turf", "synthetic", "other"];

/** Add a race card, with its horses typed or pasted as CSV. Goes to the new race when saved. */
export async function addCardAction(_: FormResult, f: FormData): Promise<FormResult> {
  const track = str(f, "track", 80);
  const raceDate = str(f, "date", 10);
  const raceNo = Number(str(f, "raceNo", 3));
  const surface = str(f, "surface", 12);
  if (track.length < 2) return { ok: false, message: "Type the track, for example 'Sample Downs'." };
  if (!isYmd(raceDate)) return { ok: false, message: "Pick the race date." };
  if (!Number.isInteger(raceNo) || raceNo < 1 || raceNo > 30) return { ok: false, message: "Race number is 1 to 30." };
  if (!SURFACES.includes(surface)) return { ok: false, message: "Pick the surface." };
  const csv = parseRaceCsv(str(f, "entries", 20000));
  if (!csv.entries.length) return { ok: false, message: csv.problems[0] === "The file is empty." ? "Add at least two horses: one per line, like 1, Sample Dancer, jockey, trainer, 5-2." : `No horses read. ${csv.problems.slice(0, 3).join(" ")}` };
  const hard = csv.problems.filter((p) => !/morning line|not used/.test(p));
  if (hard.length) return { ok: false, message: `Fix these first: ${hard.slice(0, 4).join(" ")}` };
  const r = await addCard({ track, raceDate, raceNo, distance: str(f, "distance", 30) || null, surface, raceType: str(f, "raceType", 60) || null }, csv.entries);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/race-picks");
  redirect(`/race-picks/${r.id}?added=1`);
}

export async function savePickAction(_: FormResult, f: FormData): Promise<FormResult> {
  const cardId = uuid(str(f, "card"));
  if (!cardId) return { ok: false, message: "That race isn't there any more." };
  const p = {
    win: uuid(str(f, "win")), place: uuid(str(f, "place")), show: uuid(str(f, "show")),
    exactaFirst: uuid(str(f, "ex1")), exactaSecond: uuid(str(f, "ex2")), note: str(f, "note", 280) || null,
  };
  if (!p.win && !p.place && !p.show && !p.exactaFirst) return { ok: false, message: "Pick at least one horse." };
  if (Boolean(p.exactaFirst) !== Boolean(p.exactaSecond)) return { ok: false, message: "An exacta needs a first and a second." };
  if (p.exactaFirst && p.exactaFirst === p.exactaSecond) return { ok: false, message: "Pick two different horses for the exacta." };
  const r = await savePick(cardId, p);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/race-picks/${cardId}`);
  return { ok: true, message: "Your pick is saved. It's scored when the results are in." };
}

export async function deletePickAction(f: FormData): Promise<void> {
  const cardId = uuid(str(f, "card"));
  if (!cardId) return;
  await deletePick(cardId);
  revalidatePath(`/race-picks/${cardId}`);
}

export async function addEntryAction(_: FormResult, f: FormData): Promise<FormResult> {
  const cardId = uuid(str(f, "card"));
  const programNo = str(f, "programNo", 3).toUpperCase();
  const horseName = str(f, "horse", 120);
  if (!cardId) return { ok: false, message: "That race isn't there any more." };
  if (!/^[0-9]{1,2}[A-Z]?$/.test(programNo)) return { ok: false, message: "Program number is like 1, 2 or 1A." };
  if (!horseName) return { ok: false, message: "Type the horse's name." };
  const mlIn = str(f, "ml", 10);
  const ml = cleanOdds(mlIn);
  if (mlIn && !ml) return { ok: false, message: "Morning line is odds like 5-2, or leave it empty." };
  const r = await addEntry(cardId, { programNo, horseName, jockey: str(f, "jockey", 80) || null, trainer: str(f, "trainer", 80) || null, morningLine: ml });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/race-picks/${cardId}`);
  return { ok: true, message: `Added ${programNo}, ${horseName}.` };
}

export async function scratchAction(f: FormData): Promise<void> {
  const id = uuid(str(f, "entry"));
  const cardId = uuid(str(f, "card"));
  if (!id || !cardId) return;
  await setScratched(id, str(f, "on", 2) === "1");
  revalidatePath(`/race-picks/${cardId}`);
}

export async function deleteEntryAction(f: FormData): Promise<void> {
  const id = uuid(str(f, "entry"));
  const cardId = uuid(str(f, "card"));
  if (!id || !cardId) return;
  await deleteEntry(id);
  revalidatePath(`/race-picks/${cardId}`);
}

/** Finish order: the form sends pos-<entry id> = 1..n. Winner is required; ties aren't allowed. */
export async function resultsAction(_: FormResult, f: FormData): Promise<FormResult> {
  const cardId = uuid(str(f, "card"));
  if (!cardId) return { ok: false, message: "That race isn't there any more." };
  const me = await getMe();
  const c = await getCard(cardId, Boolean(me?.isAdmin));
  if (!c.view?.canEdit) return { ok: false, message: "Only the member who added this race can enter results." };
  const finish: Record<string, number> = {};
  const used = new Set<number>();
  for (const e of c.view.entries) {
    const v = str(f, `pos-${e.id}`, 3);
    if (!v) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 30) return { ok: false, message: `Finish for ${e.horse_name} must be a number 1 to 30.` };
    if (used.has(n)) return { ok: false, message: `Two horses can't both finish ${n}.` };
    used.add(n);
    finish[e.id] = n;
  }
  if (!used.has(1)) return { ok: false, message: "Enter at least the winner (1)." };
  const r = await enterResults(cardId, finish);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/race-picks/${cardId}`);
  revalidatePath("/race-picks");
  return { ok: true, message: "Results saved. Picks are scored and the leaderboard is updated." };
}

export async function deleteCardAction(f: FormData): Promise<void> {
  const id = uuid(str(f, "card"));
  if (!id) return;
  const r = await deleteCard(id);
  revalidatePath("/race-picks");
  if (r.ok) redirect("/race-picks?deleted=1");
}
