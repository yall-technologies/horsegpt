import type { Metadata } from "next";
import { SavedPage, type SavedParams } from "@features/marketplace/server";

export const metadata: Metadata = { title: "Saved ads and searches" };

export default async function Page({ searchParams }: { searchParams: Promise<SavedParams> }) {
  return <SavedPage params={await searchParams} />;
}
