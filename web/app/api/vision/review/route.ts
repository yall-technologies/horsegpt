import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { callName, getHorse } from "@/lib/data/care";
import { db } from "@core/data/db";
import { createVideoLog, horsePhoto, horsesForMatching, insertReview, storeFrames, type MatchHorse } from "@/lib/data/vision";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { DISCIPLINES, IMAGE_MAX_BYTES, KINDS, REVIEW_KINDS, RIDE_FOCUS, VISION_MAX_IMAGES, clock, type ReviewKind } from "@/lib/vision/kinds";
import { runVision, type VisionImage } from "@/lib/vision/run";
import type { StoredResult } from "@/lib/vision/schemas";

import { need } from "@core/data/need";
import { assertAiAllowed, AiBlocked } from "@core/ai";
import { liveNumbers } from "@core/policy/live";
export const maxDuration = 60;


const Body = z.object({
  kind: z.enum(REVIEW_KINDS as [ReviewKind, ...ReviewKind[]]),
  animalId: z.string().uuid().nullable().optional(),
  question: z.string().max(500).optional(),
  discipline: z.string().max(60).optional(),
  focus: z.array(z.string().max(60)).max(RIDE_FOCUS.length).optional(),
  videoPath: z.string().max(300).nullable().optional(),
  saveToLog: z.boolean().optional(),
  logKind: z.enum(["ride", "run"]).optional(),
  images: z.array(z.object({
    data: z.string().max(Math.ceil(IMAGE_MAX_BYTES * 1.4)),
    atMs: z.number().int().min(0).max(4 * 3600_000).nullable().optional(),
    label: z.string().max(80),
  })).min(1).max(VISION_MAX_IMAGES),
});

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

// POST JSON: the pictures (JPEGs made on the phone: video frames or photos), the kind of look, the horse and
// what the member wants to know. Makes ONE model call, keeps the pictures in the member's private folder,
// saves an ai_reviews row (and for a ride, a training log with the video), and returns the review id.
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return err("Sign in to use video and photo AI.", 401);
  try { await assertAiAllowed(); } catch (e) {
    if (e instanceof AiBlocked) return err(e.message, e.status);
    throw e;
  }
  const dials = await liveNumbers(["vision_daily_limit", "vision_match_photos"] as const);
  const DAILY_LIMIT = dials.vision_daily_limit;
  const MATCH_PHOTOS = dials.vision_match_photos;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err("Something in that request didn't look right. Go back and try again.");
  const b = parsed.data;
  const info = KINDS[b.kind];

  const { sb } = await db();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [horse, { count }] = await Promise.all([
    b.animalId ? getHorse(b.animalId) : null,
    sb.from("ai_reviews").select("id", { count: "exact", head: true }).eq("user_id", me.userId).gte("created_at", since),
  ]);
  if (b.animalId && !horse) return err("That horse isn't on your list.");
  if ((b.kind === "ride" || b.kind === "gait") && !b.videoPath) return err("Add a video first.");
  if (b.videoPath && !new RegExp(`^${me.userId}/video/[0-9a-f-]{36}\\.(mp4|mov)$`).test(b.videoPath)) return err("That video didn't upload right. Pick it again.");
  if (b.discipline && !(DISCIPLINES as readonly string[]).includes(b.discipline)) return err("Pick a discipline from the list.");
  if (b.saveToLog && !b.videoPath) return err("Only a video can go on the training log.");

  if ((count ?? 0) >= DAILY_LIMIT) return err(`You've used today's ${DAILY_LIMIT} AI looks. More open up tomorrow.`, 429);

  const images: (VisionImage & { atMs: number | null })[] = [];
  for (const img of b.images) {
    const data = new Uint8Array(Buffer.from(img.data, "base64"));
    if (data.length < 100 || data.length > IMAGE_MAX_BYTES || data[0] !== 0xff || data[1] !== 0xd8) return err("One of the pictures couldn't be read. Pick it again.");
    const atMs = img.atMs ?? null;
    images.push({ data, atMs, label: atMs === null ? img.label : `${img.label} (at ${clock(atMs)} in the video)` });
  }

  // What the model is told besides the pictures.
  const lines: string[] = [`Kind of look: ${info.title}.`];
  if (horse) lines.push(`Horse: ${[callName(horse), horse.breed, horse.sex, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null].filter(Boolean).join(", ")}.`);
  if (b.discipline) lines.push(`Discipline: ${b.discipline}.`);
  if (b.focus?.length) lines.push(`The rider wants feedback on: ${b.focus.join(", ")}.`);
  if (b.question?.trim()) lines.push(`The member asks: ${b.question.trim()}`);
  if (info.media === "video") lines.push(`The pictures are ${images.length} still frames from one video, in time order.`);

  let matchList: MatchHorse[] = [];
  const extra: VisionImage[] = [];
  if (b.kind === "markings") {
    matchList = (await horsesForMatching()).slice(0, 20);
    if (matchList.length) {
      lines.push("The member's own horses (compare against these, by number):");
      matchList.forEach((h, i) => lines.push(`${i + 1}. ${h.callName}${h.callName !== h.name ? ` (${h.name})` : ""}: ${[h.color, h.sex, h.breed, h.foalYear ? `foaled ${h.foalYear}` : null].filter(Boolean).join(", ") || "no details"}. Markings on file: ${h.markings || "none written down"}.`));
      const room = VISION_MAX_IMAGES - images.length;
      const most = Math.min(MATCH_PHOTOS, room);
      const waiting = [...matchList.entries()].filter(([, h]) => h.photoPath);
      while (extra.length < most && waiting.length) {
        const next = waiting.splice(0, most - extra.length); // as many as are still needed, side by side
        const photos = await Promise.all(next.map(([, h]) => horsePhoto(h.photoPath!)));
        for (const [n, [i, h]] of next.entries()) if (photos[n]) extra.push({ data: photos[n], label: `Photo on file of horse number ${i + 1} (${h.callName}), for comparing` });
      }
    } else {
      lines.push("The member has no horses on file yet, so return no matches.");
    }
  }

  const ai = await runVision({ kind: b.kind, images: [...images, ...extra], context: lines.join("\n") });
  if (!ai.ok) return err(ai.error, 502);

  const reviewId = randomUUID();
  const stored = await storeFrames(reviewId, images.map((img, i) => ({ data: img.data, atMs: img.atMs, label: need(b.images[i], "b.images[i]").label })));
  if (!stored.ok) return err(stored.error, 502);

  let logId: string | null = null;
  if (b.saveToLog && b.videoPath) {
    const tz = await getTz();
    const summary = typeof ai.answer.summary === "string" ? ai.answer.summary : null;
    const log = await createVideoLog({
      animalId: horse?.id ?? null, kind: b.logKind ?? "ride", onDate: todayIn(tz),
      what: `${b.discipline ? `${b.discipline}: ` : ""}video with AI feedback`, notes: summary, videoPath: b.videoPath,
    });
    if (!log.ok) return err(`The feedback is ready but the training log didn't save: ${log.error}`, 502);
    logId = log.id;
  }

  const result: StoredResult = {
    answer: ai.answer, frames: stored.frames, video_path: b.videoPath ?? null, discipline: b.discipline ?? null, focus: b.focus ?? [],
    ...(b.kind === "markings" ? { matched: matchList.map((h, i) => ({ number: i + 1, animalId: h.id, name: h.callName })) } : {}),
  };
  const question = [b.focus?.join(", "), b.question?.trim()].filter(Boolean).join(". ").slice(0, 500) || null;
  const saved = await insertReview({ id: reviewId, kind: b.kind, animalId: horse?.id ?? null, trainingLogId: logId, mediaPaths: stored.frames.map((f) => f.path), question, result, model: ai.model });
  if (!saved.ok) return err(saved.error, 502);

  revalidatePath("/video");
  return NextResponse.json({ id: reviewId, logId });
}
