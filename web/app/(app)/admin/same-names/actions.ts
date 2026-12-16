"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/supabase/server";
import { sameDecide, type SameStatus } from "@/lib/directory-admin";
import type { AdminState } from "@/app/(app)/admin/directory/actions";

// Mark a "possibly the same" pair as same / different / not checked. Never merges pages (Kinnon: no auto-merge of rider IDs).
export async function decidePair(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await getMe();
  if (!me?.isAdmin) return { error: "Only HorseGPT admins can decide these." };
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const status = s("status") as SameStatus;
  if (!["open", "same", "different"].includes(status)) return { error: "Pick same, different or not checked." };
  const kind = s("kind");
  if (kind !== "person" && kind !== "horse") return { error: "Unknown page type." };
  try {
    const ok = await sameDecide(me.userId, kind, s("a"), s("b"), status, s("note") || null);
    if (!ok) return { error: "That pair wasn't found. Reload the list." };
  } catch (e) { return { error: e instanceof Error ? e.message : "That didn't save. Try again." }; }
  revalidatePath("/admin/same-names");
  return { ok: status === "same" ? "Marked as the same. Pages stay separate and now point to each other." : status === "different" ? "Marked as different people. The link is hidden." : "Back to not checked." };
}
