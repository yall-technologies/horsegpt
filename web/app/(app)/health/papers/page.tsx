import type { Metadata } from "next";
import { PapersPage } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Papers" };

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; on?: string }> }) {
  return <PapersPage {...await searchParams} />;
}
