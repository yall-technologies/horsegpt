import type { Metadata } from "next";
import { DeskReportScreen } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Season report" };

export default async function SeasonReportPage({ params, searchParams }: { params: Promise<{ animalId: string }>; searchParams: Promise<{ year?: string; layout?: string }> }) {
  const [{ animalId }, { year, layout }] = await Promise.all([params, searchParams]);
  return <DeskReportScreen animalId={animalId} year={year} layout={layout} />;
}
