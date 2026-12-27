import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChangesPage } from "@features/horse-health/server";
import { getHorse } from "@/lib/data/care";

export const metadata: Metadata = { title: "Taken-off records" };

export default async function Page({ params }: { params: Promise<{ horseId: string }> }) {
  const horse = await getHorse((await params).horseId);
  if (!horse) notFound();
  return <ChangesPage horse={horse} />;
}
