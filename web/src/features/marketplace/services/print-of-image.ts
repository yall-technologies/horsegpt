import "server-only";
import sharp from "sharp";
import { heicAsJpeg } from "@features/uploads-documents/server";
import { photoPrint, PRINT_GRID, type PhotoPrint } from "../domain/photo-print";

const read = async (bytes: Uint8Array) => photoPrint(new Uint8Array(await sharp(bytes).rotate().flatten({ background: "#fff" }).greyscale()
  .resize(PRINT_GRID.width, PRINT_GRID.height, { fit: "fill" }).toColourspace("b-w").raw().toBuffer()));

/** The print of one image file, iPhone photos included. Null when it isn't a picture that can be read. */
export async function printOfImage(bytes: Uint8Array): Promise<PhotoPrint | null> {
  try { return await read(bytes); } catch { /* maybe HEIC */ }
  const jpg = await heicAsJpeg(bytes);
  try { return jpg && await read(jpg); } catch { return null; }
}
