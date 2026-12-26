import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";

// Puts photos and PDFs from the phone into the member's own private folder. Photos are made smaller first, and never carry where they were taken.
const LONG_SIDE = 2000, JPEG_QUALITY = 0.88, NAME_MAX = 60, BYTE_HEX = 2, HEX = 16;
export type SentFile = { path: string; name: string; type: string; size: number; sha256: string };
export type SendResult = { ok: true; files: SentFile[] } | { ok: false; error: string };

async function smaller(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, LONG_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("jpeg"))), "image/jpeg", JPEG_QUALITY));
  } catch { return f; }
}
async function sha256(b: Blob) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", await b.arrayBuffer()));
  return [...bytes].map((x) => x.toString(HEX).padStart(BYTE_HEX, "0")).join("");
}

export async function sendPhotos(picked: File[]): Promise<SendResult> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { ok: false, error: "Sign in again, then try once more." };
  const files: SentFile[] = [];
  for (const f of picked) {
    const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    if (!isPdf && !f.type.startsWith("image/")) return { ok: false, error: `${f.name} isn't a photo or a PDF.` };
    const small = isPdf ? f : await smaller(f);
    let clean = small;
    const type = isPdf ? "application/pdf" : small.type || "image/jpeg";
    const name = isPdf || small === f ? f.name : `${f.name.replace(/\.[^.]+$/, "")}.jpg`;
    const path = `${data.user.id}/horse-files/${crypto.randomUUID()}/${name.replace(/[^\w.-]+/g, "_").slice(-NAME_MAX)}`;
    const up = await sb.storage.from("records").upload(path, clean = await withoutLocation(small), { contentType: type, upsert: false });
    if (up.error) return { ok: false, error: "It didn't upload. Check your signal and try again." };
    files.push({ path, name, type, size: clean.size, sha256: await sha256(clean) });
  }
  return { ok: true, files };
}
