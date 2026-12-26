import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadListing, ListingPage } from "@features/horsepages/server";
import { isValidSlug, normalizeSlug } from "@core/graph/canonical-slugs";
import { supabaseServer } from "@core/supabase/server";

export const metadata: Metadata = { title: "Page" };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; before?: string }> };

// Short address. A farm or business has one page, /profiles/<slug>, so this goes there.
export default async function PageAddress({ params, searchParams }: Props) {
  const [{ slug }, { tab, before }, sb] = await Promise.all([params, searchParams, supabaseServer()]);
  const name = normalizeSlug(slug);
  if (!isValidSlug(name)) notFound();
  const { data } = await sb.from("profiles").select("slug").eq("slug", name).maybeSingle();
  if (data) redirect(`/profiles/${data.slug}`);
  const page = await loadListing("page", slug);
  if (!page) notFound();
  return <ListingPage {...page} tab={tab} before={before} />;
}
