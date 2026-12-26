import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CareView } from "@/components/care/care-view";
import { QuickLogBox } from "@/components/quick-log/quick-log-box";
import { HorseHealthTools } from "@/components/health/horse-health-tools";
import { isCareTab } from "@/lib/care-kinds";
import { toFilter } from "@features/horse-health";
import { callName, getHorse } from "@/lib/data/care";

export async function generateMetadata({ params }: { params: Promise<{ horseId: string }> }): Promise<Metadata> {
  const h = await getHorse((await params).horseId);
  return { title: h ? `${callName(h)}: health and schedule` : "Health and schedule" };
}

export default async function CarePage({ params, searchParams }: {
  params: Promise<{ horseId: string }>; searchParams: Promise<{ tab?: string; add?: string; year?: string; all?: string; q?: string; kind?: string; from?: string; to?: string }>;
}) {
  const [{ horseId }, sp] = await Promise.all([params, searchParams]);
  const horse = await getHorse(horseId);
  if (!horse) notFound();
  return (
    <>
      <div className="mb-4 max-w-2xl"><QuickLogBox horseId={horse.id} placeholder={`Say what happened to ${callName(horse)}`} /></div>
      <CareView horse={horse} tab={isCareTab(sp.tab) ? sp.tab : "vaccines"} basePath={`/care/${horse.id}`}
        add={sp.add?.slice(0, 40) || null} year={sp.year?.slice(0, 4) || null} all={sp.all === "1"} filter={toFilter(sp)} />
      <HorseHealthTools horse={horse} />
    </>
  );
}
