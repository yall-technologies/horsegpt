import { revalidatePath } from "next/cache";

// Member settings: units, and where the barn is (for weather).
export type ActionResult = { ok: boolean; message: string; label?: string };

export function refreshAll() { revalidatePath("/", "layout"); }
