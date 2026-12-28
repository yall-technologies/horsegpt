import "server-only";
import { readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { db } from "@core/data/db";
import { heicAsJpeg } from "@features/uploads-documents/server";
import { z } from "zod";
import type { SheetRecord } from "../domain/sheet";

const cell = z.string().nullish();
const SheetReadSchema = z.object({ rows: z.array(z.object({ tag: cell, sex: cell, color: cell, weight: cell, born: cell, notes: cell })) });

/** Reads a photo of a tally sheet into lines the member checks. Null when it couldn't be read. */
export async function readTallySheet(type: string, bytes: Uint8Array): Promise<SheetRecord[] | null> {
  try {
    const heic = /hei[cf]/i.test(type);
    const picture = heic ? await heicAsJpeg(bytes) : bytes;
    if (!picture) return null;
    const { userId } = await db();
    const content = [{ type: "text" as const, text: "This is a photo of a tally sheet. Read it and fill the schema." }, { type: "file" as const, data: picture, mediaType: heic ? "image/jpeg" : type }];
    const { output } = await readStructured({ system: await livePrompt("stock.tally_sheet"), messages: [{ role: "user", content }], schema: SheetReadSchema, usage: { userId: userId ?? undefined } });
    return output.rows.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => Boolean(v))) as SheetRecord);
  } catch (e) {
    console.error("tally sheet read failed", e);
    return null;
  }
}
