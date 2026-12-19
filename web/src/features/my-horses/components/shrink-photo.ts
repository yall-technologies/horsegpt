import { PHOTO_EDGE_PX, PHOTO_JPEG_QUALITY } from "../config/limits";

// Phone photos are big: shrink to 1600 px JPEG before sending (the photos bucket takes 5 MB a file). Runs in the browser.
export async function shrink(f: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, PHOTO_EDGE_PX / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", PHOTO_JPEG_QUALITY));
    return blob ? new File([blob], "horse.jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}
