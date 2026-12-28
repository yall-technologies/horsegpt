import "server-only";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAiAllowed, AiBlocked } from "@core/ai";
import { need } from "@core/data/need";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { aiAsksSince } from "../data/run-notes";
import { getRun, listPatterns, mayShare } from "../data/runs";
import { IMAGE_MAX_BYTES, clock } from "../domain/kinds";
import { runFacts } from "../domain/run-facts";
import { askRun } from "./ask-run";
import { runWrite } from "./run-write";
import { BASE64_ROOM, DAY_MS, HOURS_4_MS, JPEG_START } from "../domain/units";

const QUESTION_MAX = 500, PICTURES_MAX = 12;
const Body = z.object({
  log: z.string().uuid(),
  task: z.enum(["notes", "frame"]),
  question: z.string().max(QUESTION_MAX).optional(),
  pictures: z.array(z.object({ data: z.string().max(Math.ceil(IMAGE_MAX_BYTES * BASE64_ROOM)), atMs: z.number().int().min(0).max(HOURS_4_MS) })).max(PICTURES_MAX),
});
const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** POST: the AI's notes on one run, or its answer about one paused picture. The rider and coaches they invited may ask. */
export async function runQuestionPost(req: Request) {
  const me = await getMe();
  if (!me) return err("Sign in to ask about a run.", 401);
  try { await assertAiAllowed(); } catch (e) {
    if (e instanceof AiBlocked) return err(e.message, e.status);
    throw e;
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err("Something in that request didn't look right. Go back and try again.");
  const { log, task, question, pictures } = parsed.data;
  if (!(await readLiveFlag(task === "notes" ? "video_ai_notes" : "video_ask_frame"))) return err("This is switched off right now.", 403);
  if (!(await mayShare())) return err("Riders under 13 need a parent linked before using video AI.", 403);
  const run = await getRun(log);
  if (!run || !(run.mine || run.coach)) return err("That run isn't available to you.", 404);
  if (task === "frame" && (!pictures.length || !question?.trim())) return err("Pause the video and type your question first.");

  const n = await liveNumbers(["vision_daily_limit", "video_ai_frames"]);
  if ((await aiAsksSince(new Date(Date.now() - DAY_MS).toISOString())) >= n.vision_daily_limit) return err(`You've used today's ${n.vision_daily_limit} AI looks. More open up tomorrow.`, 429);
  const read = pictures.slice(0, task === "frame" ? 1 : n.video_ai_frames).map((p, i) => ({ data: new Uint8Array(Buffer.from(p.data, "base64")), label: `Picture ${i + 1}, at ${clock(p.atMs)} in the video` }));
  if (read.some((p) => p.data.length > IMAGE_MAX_BYTES || p.data[0] !== JPEG_START.first || p.data[1] !== JPEG_START.second)) return err("That picture couldn't be read. Try another moment.");

  const [best, patterns] = await Promise.all([run.best_log ? getRun(run.best_log) : null, listPatterns()]);
  const facts = runFacts(run, best, patterns.find((p) => p.key === run.pattern) ?? null);
  const ai = await askRun({ task, facts: question?.trim() ? `${facts}\nThe member asks: ${question.trim()}` : facts, pictures: read });
  if (!ai.ok) return err(ai.error, 502);
  const saved = await runWrite<string>("video_note_save", {
    p_log: log, p_kind: task, p_at_ms: task === "frame" ? need(pictures[0], "picture").atMs : null, p_question: question ?? null, p_answer: ai.answer, p_model: ai.model,
  });
  if (!saved.ok) return err(saved.error, 502);
  revalidatePath(`/video/${log}`);
  return NextResponse.json({ id: saved.value, answer: ai.answer });
}
