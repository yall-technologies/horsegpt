// A look for a photo, made on the phone. Each is how red, green and blue are mixed, and what is added.
export type Look = "plain" | "warm" | "cool" | "bright" | "mono";
export const LOOKS: { key: Look; label: string }[] = [{ key: "plain", label: "As it is" }, { key: "warm", label: "Warm" }, { key: "cool", label: "Cool" }, { key: "bright", label: "Bright" }, { key: "mono", label: "Black and white" }];
type Mix = { r: number; g: number; b: number; add: number; gray?: true };
const MIX: Record<Exclude<Look, "plain">, Mix> = { warm: { r: 1.1, g: 1.02, b: 0.88, add: 4 }, cool: { r: 0.92, g: 1, b: 1.1, add: 2 }, bright: { r: 1.12, g: 1.12, b: 1.12, add: 10 }, mono: { r: 1, g: 1, b: 1, add: 0, gray: true } };
const GRAY = { r: 0.299, g: 0.587, b: 0.114 }, PIXEL = 4, QUALITY = 0.9;

/** Changes the colors in place. Kept apart from the canvas so it can be tested. */
export function paint(px: Uint8ClampedArray, look: Look): void {
  if (look === "plain") return;
  const m = MIX[look];
  for (let i = 0; i < px.length; i += PIXEL) {
    const [r = 0, g = 0, b = 0] = [px[i], px[i + 1], px[i + 2]], even = GRAY.r * r + GRAY.g * g + GRAY.b * b;
    px[i] = (m.gray ? even : r) * m.r + m.add; px[i + 1] = (m.gray ? even : g) * m.g + m.add; px[i + 2] = (m.gray ? even : b) * m.b + m.add;
  }
}

export async function withLook(file: File, look: Look): Promise<File> {
  if (look === "plain") return file;
  const pic = await createImageBitmap(file), c = document.createElement("canvas");
  c.width = pic.width; c.height = pic.height;
  const g = c.getContext("2d");
  if (!g) throw new Error("That photo can't be edited here.");
  g.drawImage(pic, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  paint(data.data, look);
  g.putImageData(data, 0, 0);
  const out = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", QUALITY));
  if (!out) throw new Error("That photo can't be edited here.");
  return new File([out], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
}
