import type { Metadata } from "next";
import { titleFor } from "@features/app-shell";
import { screensOf } from "@features/app-store";
import { AppPage } from "@features/app-store/server";

export const metadata: Metadata = { title: "About this app" };
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <AppPage appKey={key} screens={screensOf(key).map((href) => ({ href, label: titleFor(href) }))} />;
}
