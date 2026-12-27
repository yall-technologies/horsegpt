import type { Metadata } from "next";
import { WantedPage, type WantedParams } from "@features/marketplace/server";

export const metadata: Metadata = { title: "Wanted" };

export default async function Page({ searchParams }: { searchParams: Promise<WantedParams> }) {
  return <WantedPage params={await searchParams} />;
}
