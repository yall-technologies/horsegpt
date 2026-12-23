import type { Metadata } from "next";
import { NewDmPage } from "@features/messages/server";

export const metadata: Metadata = { title: "New message" };
export default function Page({ searchParams }: { searchParams: Promise<{ q?: string; to?: string; member?: string; profile?: string; note?: string }> }) {
  return <NewDmPage searchParams={searchParams} />;
}
