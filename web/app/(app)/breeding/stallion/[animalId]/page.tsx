import type { Metadata } from "next";
import { DeskStallionScreen } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "My stallion" };

export default async function StallionPage({ params, searchParams }: { params: Promise<{ animalId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ animalId }, { tab }] = await Promise.all([params, searchParams]);
  return <DeskStallionScreen animalId={animalId} tab={tab} />;
}
