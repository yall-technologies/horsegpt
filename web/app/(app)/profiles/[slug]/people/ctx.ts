import "server-only";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getPageState, getProfileBySlug, type PageRef } from "@/lib/data/page-people";
import { KIND_LABEL, type Kind } from "@/lib/profiles";

// What every farm or business People screen needs: the page, the viewer's access, and the addresses.
export async function profileCtx(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  const { profile, failed } = await getProfileBySlug(slug);
  if (failed) throw new Error("profile did not load");
  if (!profile) notFound();
  const page: PageRef = { kind: "profile", ref: profile.id };
  const [me, st] = await Promise.all([getMe(), getPageState(page)]);
  // Until shared ownership is switched on, the member who made the page manages it.
  const state = st.load === "missing" && me?.userId === profile.owner_id ? { ...st.state, my_access: "Full owner" as const } : st.state;
  const base = `/profiles/${profile.slug}/people`;
  return { profile, page, state, base, back: `/profiles/${profile.slug}`, team: base, kindLabel: KIND_LABEL[profile.kind as Kind] ?? "Page" };
}
