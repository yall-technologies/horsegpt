import "server-only";
import type { Attachment } from "../domain/attachment";
import { pieceLinks } from "./piece-links";

// Links for every attachment on one screen of messages.
export const threadLinks = (rows: { attachments: Attachment[] }[]) => pieceLinks(rows.flatMap((m) => m.attachments));
