import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AddRecordSheet } from "@/components/care/add-record-sheet";
import { InjuriesPage, healthLists, viewerOf } from "@features/horse-health/server";
import { todayIn } from "@/lib/care-dates";
import { kindsForTab } from "@/lib/care-kinds";
import { callName, getHorse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Injuries and photos" };

export default async function Page({ params, searchParams }: { params: Promise<{ horseId: string }>; searchParams: Promise<{ spot?: string }> }) {
  const [{ horseId }, { spot }] = await Promise.all([params, searchParams]);
  const horse = await getHorse(horseId);
  if (!horse) notFound();
  const [lists, viewer, tz] = await Promise.all([healthLists(), viewerOf(horse.id), getTz()]);
  const name = callName(horse);
  const add = viewer.canEdit ? (
    <AddRecordSheet label="Add an injury" title={`Add an injury for ${name}`} form={{ horses: [{ id: horse.id, name }], kinds: kindsForTab("vet", lists.kinds), area: "health",
      defaultHorse: horse.id, defaultKind: "injury", today: todayIn(tz), spots: lists.bodySpots }} />
  ) : undefined;
  return <InjuriesPage horse={horse} spot={spot ?? ""} add={add} />;
}
