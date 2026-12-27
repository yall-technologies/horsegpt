import "server-only";
import { readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { db } from "@core/data/db";
import { supabaseService } from "@core/supabase/service";
import { stripLocation } from "@core/photos/strip-location";
import { heicAsJpeg } from "@features/uploads-documents/server";
import { coverChoices } from "../data/choices";
import { PaperAnswer, checkPaper } from "../domain/paper";

const JOB = "insurance_paper";
const DAY_MS = 86_400_000;
const MAX_PHOTO_BYTES = 15_000_000;
const TYPES: Readonly<Record<string, string>> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };
const FAILED = "I couldn't read that page. Try a sharper photo, or type it in.";

type Answer = { boxes: Record<string, string>; check: string[]; message?: undefined } | { boxes?: undefined; check?: undefined; message: string };

/** Pages this member has had read in the last day. Null when it can't be counted. */
async function readToday(userId: string): Promise<number | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const { count, error } = await sb.from("ai_usage").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("job", `${JOB}:vision`).eq("outcome", "ok").gte("created_at", new Date(Date.now() - DAY_MS).toISOString());
  return error ? null : count ?? 0;
}

/** Reads one photo of a policy page, in the member's own folder, through the app's AI reader. It only answers: nothing is saved. */
export async function paperRead(userId: string, path: string): Promise<Answer> {
  if (!(await readLiveFlag("insurance_paper_read"))) return { message: "Reading policy pages is switched off." };
  const type = TYPES[path.split(".").pop()?.toLowerCase() ?? ""];
  if (!path.startsWith(`${userId}/insurance/`) || path.includes("..") || !type) return { message: "Pick a photo of the page first." };
  const [{ insurance_paper_reads_day: most }, used] = await Promise.all([liveNumbers(["insurance_paper_reads_day"] as const), readToday(userId)]);
  if (used === null) return { message: "The AI is busy right now. You can type it in." };
  if (used >= most) return { message: "You've had today's pages read. Type this one in, or try tomorrow." };
  const stop = await aiReaderStop();
  if (stop) return { message: `${stop} You can type it in.` };

  const { sb } = await db();
  const file = await sb.storage.from("records").download(path);
  if (file.error || !file.data || file.data.size > MAX_PHOTO_BYTES) return { message: FAILED };
  let bytes: Uint8Array = stripLocation(new Uint8Array(await file.data.arrayBuffer())).bytes;
  let mediaType = type;
  if (type === "image/heic" || type === "image/heif") {
    const jpg = await heicAsJpeg(bytes);
    if (!jpg) return { message: FAILED };
    bytes = jpg; mediaType = "image/jpeg";
  }
  const kinds = (await coverChoices()).kinds.map((k) => k.key);
  try {
    const { output } = await readStructured({
      system: await livePrompt("insurance.paper_read", { kinds: kinds.join(", ") }),
      messages: [{ role: "user", content: [{ type: "text", text: "Here is the policy page. Read it and fill the schema." }, { type: "file", data: bytes, mediaType }] }],
      schema: PaperAnswer, usage: { userId }, job: JOB,
    });
    return checkPaper(output, kinds);
  } catch (e) {
    console.error("[insurance] paper read:", e instanceof Error ? e.message : e);
    return { message: FAILED };
  }
}
