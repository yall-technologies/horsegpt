import type { Metadata } from "next";
import Link from "next/link";
import { StopForm } from "@/components/travel/stops";
import { Icon, PageHeader } from "@/components/ui";
import { isState } from "@/lib/travel/states";

export const metadata: Metadata = { title: "Add a stop" };

export default async function NewStopPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return (
    <div className="mx-auto grid max-w-[720px] gap-2">
      <div><Link href="/travel/stops" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Overnight stops</Link></div>
      <PageHeader title="Add a stop" sub="Only add places you know take horses. You see it right away; other members see it after a quick review." />
      <StopForm defaultState={isState(state) ? state : undefined} />
    </div>
  );
}
