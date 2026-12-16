import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { DISEASES, TRAVEL_NOTE } from "@/lib/outbreak";

export const metadata: Metadata = { title: "Horse diseases to know" };

export default function DiseasesPage() {
  return (
    <>
      <p className="mt-1"><Link href="/health/alerts">Outbreak alerts</Link></p>
      <PageHeader title="Horse diseases to know" sub="Signs, how each spreads, vaccines, quarantine, and travel. From the AAEP, USDA APHIS and the Equine Disease Communication Center." />
      <ul className="grid gap-4 md:grid-cols-2">
        {DISEASES.map((d) => (
          <li key={d.slug}><Card className="h-full"><h2 className="mb-1 text-[19px]">{d.name}</h2><p className="mb-3 text-muted">{d.signs[0]}</p><Link href={`/health/diseases/${d.slug}`} className="font-semibold">Read about {d.name.split(" (")[0].toLowerCase()}</Link></Card></li>
        ))}
      </ul>
      <p className="mt-5 max-w-3xl text-[14.5px] text-muted">{TRAVEL_NOTE}</p>
    </>
  );
}
