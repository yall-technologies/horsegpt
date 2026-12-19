import { revalidatePath } from "next/cache";
import { getBreeding, type Breeding } from "@/lib/data/breeding";

export type BreedingResult = { ok: boolean; message: string } | null;

export const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
export const num = (f: FormData, k: string, min: number, max: number): number | null => {
  const s = str(f, k, 20).replace(/,/g, "");
  if (!s) return null;
  const v = Number(s);
  return Number.isFinite(v) && v >= min && v <= max ? v : NaN;
};
export const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";

export function refresh(id?: string) {
  revalidatePath("/breeding");
  if (id) revalidatePath(`/breeding/${id}`);
  revalidatePath("/calendar");
  revalidatePath("/today");
}

export async function mine(id: string): Promise<{ b: Breeding | null; error: string | null }> {
  const r = await getBreeding(id);
  if (r.state === "error") return { b: null, error: "That breeding couldn't be read. Try again in a minute." };
  if (!r.row) return { b: null, error: "That breeding wasn't found, or it isn't one of yours." };
  return { b: r.row, error: null };
}

export const isRedirect = (e: unknown) => typeof e === "object" && e !== null && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT");
