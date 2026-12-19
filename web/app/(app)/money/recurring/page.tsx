import type { Metadata } from "next";
import Link from "next/link";
import { RecurringPanel } from "@/components/money/recurring-panel";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { db } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Recurring bills" };

export default async function RecurringPage() {
  const [horses, auth, tz] = await Promise.all([listHorses(), db(), getTz()]);
  const month = todayIn(tz).slice(0, 7);
  return (
    <>
      <PageHeader title="Recurring bills" sub="Board, insurance and other bills that come every month. Set them once, then add the month's bills with one button." />
      <p className="mb-4"><Link href="/money" className="inline-flex min-h-12 items-center font-semibold">Back to Money</Link></p>
      <RecurringPanel userId={auth.userId ?? "me"} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} month={month} />
    </>
  );
}
