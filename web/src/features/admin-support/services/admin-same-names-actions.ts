"use server";
import { saidThrown } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { decideSame, type SameStatus } from "@/lib/names-admin";
import type { AdminState } from "./save-listing-action";

// Decide a "possibly the same" pair. For people "same" joins the pages and "different" takes a join back; both can be changed later.
const BARE_160 = 160;
export async function decidePair(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await getMe();
  if (!me?.isAdmin) return { error: "Only HorseGPT admins can decide these." };
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const status = s("status") as SameStatus;
  if (!["open", "same", "different"].includes(status)) return { error: "Pick same, different or not checked." };
  const kind = s("kind");
  if (kind !== "person" && kind !== "horse") return { error: "Unknown page type." };
  try {
    const ok = await decideSame(me.userId, kind, s("a"), s("b"), status, s("note") || null);
    if (!ok) return { error: "That pair wasn't found. Reload the list." };
  } catch (e) { return { error: saidThrown(e) }; }
  revalidatePath("/admin/same-names");
  revalidatePath("/studio/match");
  // The decided pair leaves this list, so its own "saved" line would vanish with it.
  // Go back to the same list with a confirmation the page shows at the top.
  const rawBack = s("back");
  const back = rawBack === "/studio/match" || rawBack.startsWith("/studio/match?")
    ? rawBack
    : rawBack === "/admin/same-names" || rawBack.startsWith("/admin/same-names?")
      ? rawBack
      : "/admin/same-names";
  const u = new URL(back, "https://x.invalid");
  u.searchParams.set("done", status);
  u.searchParams.set("pair", `${s("name_a") || s("a")} & ${s("name_b") || s("b")}`.slice(0, BARE_160));
  redirect(`${u.pathname}?${u.searchParams}`);
}
