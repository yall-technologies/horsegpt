import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GatePage } from "@features/horse-health/server";
import { getHorse } from "@/lib/data/care";

export const metadata: Metadata = { title: "Papers at the gate" };

export default async function Page({ params }: { params: Promise<{ horseId: string }> }) {
  const horse = await getHorse((await params).horseId);
  if (!horse) notFound();
  return <GatePage horse={horse} />;
}
