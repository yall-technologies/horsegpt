import { heicToJpeg } from "@features/uploads-documents";
import { PHOTO_MAX_BYTES } from "../domain/sheet";

const BIG = 2400;
const MIDDLE = 1800;
const SMALL = 1200;
const SIDES = [BIG, MIDDLE, SMALL];
const QUALITY = 0.8;

/** Makes a phone photo small enough to send. A photo the browser can't open is left as it is. */
export async function shrinkPhoto(file: File): Promise<File> {
  const photo = await heicToJpeg(file);
  if (photo.size <= PHOTO_MAX_BYTES || typeof createImageBitmap !== "function") return photo;
  try {
    const picture = await createImageBitmap(photo);
    let out = photo;
    for (const side of SIDES) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(picture.width * scale);
      canvas.height = Math.round(picture.height * scale);
      canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", QUALITY));
      if (blob) out = new File([blob], "sheet.jpg", { type: "image/jpeg" });
      if (out.size <= PHOTO_MAX_BYTES) break;
    }
    picture.close();
    return out;
  } catch {
    return photo;
  }
}
