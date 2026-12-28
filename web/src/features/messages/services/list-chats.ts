import "server-only";
import { coverRows } from "../domain/cover-rows";
import type { Box, ChatKind, ChatRow } from "../domain/types";
import { photoLinks } from "./photos";
import { rows } from "./rows";

export async function listChats(o: { box?: Box; kind?: ChatKind | null; q?: string | null; unread?: boolean } = {}) {
  const r = await rows<ChatRow>("msg_inbox", { p_box: o.box ?? "main", p_kind: o.kind ?? null, p_q: o.q || null, p_unread: o.unread ?? false });
  return { ...r, rows: await photoLinks(coverRows(r.rows, "preview")) };
}
