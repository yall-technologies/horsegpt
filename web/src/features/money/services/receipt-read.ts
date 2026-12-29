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
import { listCategories } from "../data/categories";
import { ReceiptAnswer, checkReceipt, type ReceiptFields } from "../domain/receipt";
import { MAX_AMOUNT_CENTS, WORDS } from "../config/money-limits";

const JOB = "papers";
const DAY_MS = 86_400_000;
const MAX_PHOTO_BYTES = 15_000_000;
const TYPES: Readonly<Record<string, string>> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };
const FAILED = "I couldn't read that receipt. Try a sharper photo, or type it in.";

type Answer = { fields: ReceiptFields; message?: undefined } | { fields?: undefined; message: string };

/** Receipts this member has had read in the last day. Null when it can't be counted. */
async function readToday(userId: string): Promise<number | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const { count, error } = await sb.from("ai_usage").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("job", "read:vision").eq("outcome", "ok").gte("created_at", new Date(Date.now() - DAY_MS).toISOString());
  return error ? null : count ?? 0;
}

/** Reads one receipt photo in the member's own folder through the app's AI reader. It only answers: nothing is saved. */
export async function receiptRead(userId: string, path: string, today: string, offered: string[]): Promise<Answer> {
  if (!(await readLiveFlag("money_receipt_read"))) return { message: "Reading receipts is switched off." };
  const type = TYPES[path.split(".").pop()?.toLowerCase() ?? ""];
  if (!path.startsWith(`${userId}/receipts/`) || path.includes("..") || !type) return { message: "Pick a photo of the receipt first." };
  const [{ money_receipt_reads_day: most }, used] = await Promise.all([liveNumbers(["money_receipt_reads_day"] as const), readToday(userId)]);
  if (used === null) return { message: "The AI is busy right now. You can type it in." };
  if (used >= most) return { message: "You've had today's receipts read. Type this one in, or try tomorrow." };
  const stop = await aiReaderStop("papers");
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
  const categories = (await listCategories()).filter((c) => c.kind === "expense" && c.active && offered.includes(c.id));
  try {
    const { output } = await readStructured({
      system: await livePrompt("money.receipt_read", { categories: categories.map((c) => c.key).join(", ") }),
      messages: [{ role: "user", content: [{ type: "text", text: "Here is the receipt. Read it and fill the schema." }, { type: "file", data: bytes, mediaType }] }],
      schema: ReceiptAnswer, usage: { userId }, job: JOB,
    });
    return { fields: checkReceipt(output, { today, maxCents: MAX_AMOUNT_CENTS, maxVendor: WORDS.name, categories }) };
  } catch (e) {
    console.error("[money] receipt read:", e instanceof Error ? e.message : e);
    return { message: FAILED };
  }
}
