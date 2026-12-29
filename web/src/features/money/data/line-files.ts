import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { recordFilesFor, signedLinks } from "@features/uploads-documents/server";
import type { Line } from "../domain/line";

/** For one page of lines: signed links to receipts, and which expenses came from a care record. */
export async function lineExtras(lines: Line[]): Promise<{ links: Record<string, string>; fromCare: Set<string> }> {
  const { sb } = await db();
  const ids = lines.filter((l) => l.table === "expenses").map((l) => l.id);
  const [links, care] = await Promise.all([
    signedLinks(lines.flatMap((l) => (l.receiptPath ? [l.receiptPath] : []))),
    ids.length ? loadRows<{ id: string }>(sb.from("expenses").select("id").in("id", ids).not("care_record_id", "is", null)) : null,
  ]);
  return { links, fromCare: new Set(care?.rows.map((r) => r.id) ?? []) };
}

export type KeptFile = { id: string; name: string; url: string | null };

/** The member's own files on one line, each with a link that opens it for a few minutes. */
export async function filesOnLine(table: Line["table"], id: string, receiptPath: string | null): Promise<{ files: KeptFile[]; receipt: string | null }> {
  const kept = (await recordFilesFor(table === "expenses" ? "expense" : "other", [id])).get(id) ?? [];
  const links = await signedLinks([...kept.map((f) => f.file_path), ...(receiptPath ? [receiptPath] : [])]);
  return { files: kept.map((f) => ({ id: f.id, name: f.file_name ?? "File", url: links[f.file_path] ?? null })), receipt: receiptPath ? links[receiptPath] ?? null : null };
}
