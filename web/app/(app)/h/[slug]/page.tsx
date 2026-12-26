import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadListing, ListingPage } from "@features/horsepages/server";
import { entityHref, isSlug } from "@/lib/entity-core";

export const metadata: Metadata = { title: "Horse" };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; before?: string }> };

// Short address. A horse from the records has one page, /horse/<id>, so this goes there.
export default async function HorseAddress({ params, searchParams }: Props) {
  const [{ slug }, { tab, before }] = await Promise.all([params, searchParams]);
  if (isSlug(slug)) redirect(entityHref("horse", slug));
  const page = await loadListing("horse", slug);
  if (!page) notFound();
  return <ListingPage {...page} tab={tab} before={before} />;
}
