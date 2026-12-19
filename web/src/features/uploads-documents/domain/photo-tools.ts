
const WIDE = { w: 16, h: 9 } as const;
const TALL = { w: 4, h: 5 } as const;
const REVOKE_AFTER_MS = 5000;
const JPEG_QUALITY = 0.9;
// Basic photo tools that run on the phone (no outside service): turn a photo a quarter turn, or crop it to a shape from the middle.
export type CropShape = "original" | "square" | "wide" | "tall";
export const CROP_LABEL: Record<CropShape, string> = { original: "Whole photo", square: "Square", wide: "Wide (16:9)", tall: "Tall (4:5)" };
const RATIO: Record<CropShape, number | null> = { original: null, square: 1, wide: WIDE.w / WIDE.h, tall: TALL.w / TALL.h };

async function load(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That photo can't be edited here.")); i.src = url; });
  } finally { setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS); }
}
const toFile = (c: HTMLCanvasElement, file: File) => new Promise<File>((res, rej) => {
  const png = file.type === "image/png";
  c.toBlob((b) => (b ? res(new File([b], file.name.replace(/\.\w+$/, "") + (png ? ".png" : ".jpg"), { type: png ? "image/png" : "image/jpeg" })) : rej(new Error("That photo can't be edited here."))), png ? "image/png" : "image/jpeg", JPEG_QUALITY);
});

export async function rotatePhoto(file: File): Promise<File> {
  const img = await load(file);
  const c = document.createElement("canvas");
  c.width = img.naturalHeight; c.height = img.naturalWidth;
  const g = c.getContext("2d")!;
  g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(img, 0, 0);
  return toFile(c, file);
}

export async function cropPhoto(file: File, shape: CropShape): Promise<File> {
  const r = RATIO[shape];
  if (!r) return file;
  const img = await load(file);
  const w = img.naturalWidth, h = img.naturalHeight;
  let cw = w, ch = Math.round(w / r);
  if (ch > h) { ch = h; cw = Math.round(h * r); }
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  c.getContext("2d")!.drawImage(img, Math.round((w - cw) / 2), Math.round((h - ch) / 2), cw, ch, 0, 0, cw, ch);
  return toFile(c, file);
}
