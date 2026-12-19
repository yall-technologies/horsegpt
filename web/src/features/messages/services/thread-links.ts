import "server-only";
import type { Message } from "./list-messages";
import { attachmentLinks } from "./attachment-links";

// Links for every attachment on one screen of messages.
export const threadLinks = (rows: Message[]) => attachmentLinks(rows.flatMap((m) => m.attachments.map((a) => a.path)));
