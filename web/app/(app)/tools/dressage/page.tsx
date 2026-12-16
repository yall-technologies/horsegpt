import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/tools/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PRACTICE_TESTS } from "@/lib/tools/dressage";

export const metadata: Metadata = { title: "Dressage practice tests" };

export default function DressageList() {
  return (
    <>
      <BackLink />
      <PageHeader title="Dressage practice tests" sub="Learn a test step by step, have your phone read it out while you ride, and see every movement drawn in the arena." />
      <div className="grid max-w-3xl gap-4">
        <ul className="grid gap-3">
          {PRACTICE_TESTS.map((t) => (
            <li key={t.slug}>
              <Link href={`/tools/dressage/${t.slug}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="font-bold">{t.title}</span>
                <span className="text-[15px] text-muted">{t.level} · {t.arena === "20x40" ? "20 × 40 m arena" : "20 × 60 m arena"} · {t.movements.length} movements</span>
                <span className="text-[15px]">{t.about}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Card tone="cream">
          <h2 className="mb-1 text-[17px]">These are practice tests, not official ones</h2>
          <p>We wrote these for practice. Official tests are copyrighted and change every few years. For a show, buy the current test from the{" "}
            <a href="https://www.usef.org" target="_blank" rel="noreferrer">US Equestrian Federation (usef.org)</a> or the{" "}
            <a href="https://www.usdf.org" target="_blank" rel="noreferrer">US Dressage Federation (usdf.org)</a>, or for western dressage from the{" "}
            <a href="https://www.westerndressageassociation.org" target="_blank" rel="noreferrer">Western Dressage Association</a>.</p>
        </Card>
      </div>
    </>
  );
}
