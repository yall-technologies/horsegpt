export type AdValues = {
  title: string; description: string; price: string; price_mode: string; breed: string; sex: string; color: string; foal_year: string; height: string;
  disciplines: string[]; sire: string; dam: string; city: string; state: string; video_url: string; share_records: boolean; animal_id: string;
  registry_horse_id: string; profile_id: string; details: Record<string, unknown>;
};
export type ExistingPhoto = { path: string; url: string | null };
export type NewPhoto = { key: string; file: File; url: string };

export const BLANK: AdValues = { title: "", description: "", price: "", price_mode: "", breed: "", sex: "", color: "", foal_year: "", height: "", disciplines: [],
  sire: "", dam: "", city: "", state: "", video_url: "", share_records: false, animal_id: "", registry_horse_id: "", profile_id: "", details: {} };

// Phone photos are big: shrink to 2000 px JPEG in the browser before sending, so posting stays quick on a weak signal.
export async function shrink(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1_200_000) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}
