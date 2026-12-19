"use client";
import { fitBox } from "../domain/media";

// Makes a smaller JPEG of a photo on the phone (standard quality, low-data previews, scans). When the browser can't
// read the photo (some HEIC files), the original is kept, so a send never fails here.
const JPEG_QUALITY = 0.85;
const SCAN_CONTRAST = 1.4;
const MID_GRAY = 128;
const SCAN_PUSH = 20;
const WHITE = 255;
const RGBA = 4;

export async function shrinkImage(file: Blob, maxPx: number, scan = false): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const box = fitBox(bmp.width, bmp.height, maxPx);
    const canvas = document.createElement("canvas");
    canvas.width = box.width;
    canvas.height = box.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    if (scan) ctx.filter = `grayscale(1) contrast(${SCAN_CONTRAST})`;
    ctx.drawImage(bmp, 0, 0, box.width, box.height);
    bmp.close();
    if (scan) {
      // Lighten the paper and darken the ink a little more, like a scanner.
      const img = ctx.getImageData(0, 0, box.width, box.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += RGBA) {
        const v = (d[i] ?? 0) > MID_GRAY ? Math.min(WHITE, (d[i] ?? 0) + SCAN_PUSH) : Math.max(0, (d[i] ?? 0) - SCAN_PUSH);
        d[i] = v; d[i + 1] = v; d[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);
    }
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", JPEG_QUALITY));
    return out && (scan || out.size < file.size) ? out : file;
  } catch {
    return file;
  }
}
