import "server-only";
import sharp from "sharp";
import { heicAsJpeg } from "./heic-as-jpeg";

/** A photo a reading model can open: as it is, or an iPhone photo (HEIC) made a JPEG. Null when it won't open at all. */
export async function photoForReading(bytes: Uint8Array): Promise<Uint8Array | null> {
  const opens = await sharp(bytes).metadata().then((m) => m.format !== "heif", () => false);
  return opens ? bytes : heicAsJpeg(bytes);
}
