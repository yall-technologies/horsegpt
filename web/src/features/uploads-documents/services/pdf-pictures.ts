import "server-only";
import sharp from "sharp";
import { extractImages, getDocumentProxy } from "unpdf";
import { SCAN } from "../config/limits";

type Pdf = Awaited<ReturnType<typeof getDocumentProxy>>;

/** The one picture that covers a scanned page, as a photo. Null when the page isn't one whole picture: a logo, or a scan cut in pieces, would only show part of the paper. */
async function pageAsPhoto(pdf: Pdf, n: number): Promise<Uint8Array | null> {
  const page = await pdf.getPage(n);
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = page.view;
  const whole = (x1 - x0) * (y1 - y0);
  const covering = (await extractImages(pdf, n)).filter((i) => i.bounds.width * i.bounds.height >= whole * SCAN.coversPage);
  const [picture] = covering;
  if (!picture || covering.length > 1 || Math.min(picture.width, picture.height) < SCAN.leastSide) return null;
  return new Uint8Array(await sharp(picture.data, { raw: { width: picture.width, height: picture.height, channels: 4 } }).flatten({ background: "#fff" })
    .rotate(page.rotate).resize(SCAN.longSide, SCAN.longSide, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: SCAN.jpegQuality }).toBuffer());
}

/** The pages of a scanned PDF as photos, because our reading models take photos but refuse PDF files. Null when any page can't be shown whole. */
export async function pdfPictures(bytes: Uint8Array): Promise<Uint8Array[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pdf: Pdf | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("pdf pictures timed out")), SCAN.limitMs); });
  late.catch(() => {});
  try {
    pdf = await Promise.race([getDocumentProxy(new Uint8Array(bytes), { maxImageSize: SCAN.maxPixels }), late]);
    // More pages than are read would leave some unseen, so such a PDF isn't read at all.
    if (!pdf.numPages || pdf.numPages > SCAN.maxPages) return null;
    const photos: Uint8Array[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const photo = await Promise.race([pageAsPhoto(pdf, n), late]);
      if (!photo) return null;
      photos.push(photo);
    }
    return photos;
  } catch (e) {
    console.error("[uploads] scanned pdf:", (e as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
    // unpdf's type leaves out destroy(); call it when the object has it.
    void (pdf as unknown as { destroy?: () => Promise<void> } | undefined)?.destroy?.().catch(() => {});
  }
}
