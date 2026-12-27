import "server-only";

const JPEG_QUALITY = 0.88;

/** Turns an iPhone photo (HEIC) into a JPEG, for readers that can't open HEIC. Null when it can't be read. */
export async function heicAsJpeg(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const { default: convert } = await import("heic-convert");
    return new Uint8Array((await convert({ buffer: bytes, format: "JPEG", quality: JPEG_QUALITY })) as ArrayBuffer);
  } catch { return null; }
}
