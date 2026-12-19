
const JPEG_QUALITY = 0.88;
// iPhones save photos as HEIC. The reading model rejects HEIC, which is why chat photo uploads
// saved but never got read. Safari and iOS browsers can open HEIC themselves, so the phone turns
// the photo into a JPEG before it is sent. Anything else (or a browser that can't open HEIC) is left as it is.
const isHeic = (f: File) => /^image\/hei[cf]$/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

export async function heicToJpeg(f: File): Promise<File> {
  if (!isHeic(f) || typeof createImageBitmap !== "function") return f;
  try {
    const bmp = await createImageBitmap(f);
    const max = 3000;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", JPEG_QUALITY));
    if (!blob) return f;
    return new File([blob], f.name.replace(/\.(heic|heif)$/i, "") + ".jpg", { type: "image/jpeg", lastModified: f.lastModified });
  } catch {
    return f;
  }
}
