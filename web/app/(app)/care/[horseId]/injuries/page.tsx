import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InjuriesPage } from "@features/horse-health/server";
import { getHorse } from "@/lib/data/care";

export const metadata: Metadata = { title: "Injuries and photos" };

export default async function Page({ params, searchParams }: { params: Promise<{ horseId: string }>; searchParams: Promise<{ spot?: string }> }) {
  const [{ horseId }, { spot }] = await Promise.all([params, searchParams]);
  const horse = await getHorse(horseId);
  if (!horse) notFound();
  return <InjuriesPage horse={horse} spot={spot ?? ""} />;
}
