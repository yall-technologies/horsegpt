import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadListing, ListingPage } from "@features/horsepages/server";
import { normalizeSlug } from "@core/graph/canonical-slugs";
import { resolveMemberRef } from "@/lib/data/handles";

export const metadata: Metadata = { title: "Person" };

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string; before?: string }> };

// Short address, also /@<handle>. A member has one page, /members/<handle>, so this goes there.
export default async function PersonAddress({ params, searchParams }: Props) {
  const [{ handle }, { tab, before }] = await Promise.all([params, searchParams]);
  const member = normalizeSlug(handle);
  if (await resolveMemberRef(member)) redirect(`/members/${member}`);
  const page = await loadListing("person", handle);
  if (!page) notFound();
  return <ListingPage {...page} tab={tab} before={before} />;
}
