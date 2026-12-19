import "server-only";
import { storedPaths, type Attachment } from "../domain/attachment";
import { attachmentLinks } from "./attachment-links";

// Links for every piece on one screen: files with their small copies and live-photo clips, and stickers.
export async function pieceLinks(pieces: Attachment[]): Promise<Map<string, string>> {
  const [files, stickers] = await Promise.all([
    attachmentLinks(pieces.flatMap(storedPaths)),
    attachmentLinks(pieces.filter((a) => a.kind === "sticker").map((a) => a.path), "stickers"),
  ]);
  return new Map([...files, ...stickers]);
}
