import type { Metadata } from "next";
import { titleFor } from "@features/app-shell";
import { screensOf } from "@features/app-store";
import { AppPage } from "@features/app-store/server";

export const metadata: Metadata = { title: "About this app" };
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  // A page with no title of its own answers "HorseGPT", and two pages can share a title: list each title once.
  const titled = screensOf(key).map((href) => ({ href, label: titleFor(href) })).filter((s) => s.label !== "HorseGPT");
  return <AppPage appKey={key} screens={titled.filter((s, at) => titled.findIndex((t) => t.label === s.label) === at)} />;
}
