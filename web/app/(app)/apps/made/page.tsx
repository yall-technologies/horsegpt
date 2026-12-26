import type { Metadata } from "next";
import { MadeAppsPage } from "@features/app-store/server";

export const metadata: Metadata = { title: "Made by members" };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <MadeAppsPage words={(await searchParams).q ?? ""} />;
}
