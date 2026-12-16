import type { Metadata } from "next";
import Link from "next/link";
import { AddCardForm } from "@/components/racing/add-card-form";
import { NoBets } from "@/components/racing/no-bets";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Add a race" };

export default async function NewRace() {
  const today = todayIn(await getTz());
  return (
    <>
      <p className="mb-2"><Link href="/race-picks" className="underline">Back to race picks</Link></p>
      <PageHeader title="Add a race" sub="Copy the race from the program. Type the horses, paste them, or read a CSV file." />
      <NoBets />
      <Card className="mt-5"><AddCardForm today={today} /></Card>
    </>
  );
}
