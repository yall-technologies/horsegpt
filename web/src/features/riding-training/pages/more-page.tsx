import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";
import { loadRideRules } from "../data/load-rules";
import { ridePagesOn } from "../domain/ride-pages";

export const moreMetadata: Metadata = { title: "More riding" };

export async function MorePage() {
  const { on } = await loadRideRules();
  return (
    <>
      <PageHeader title="More riding" sub="Everything else you can do with your rides." />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ridePagesOn(on).filter((p) => !p.tab).map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="grid h-full min-h-16 content-start gap-1 rounded-[16px] border border-line bg-card p-4 no-underline hover:border-teal">
              <span className="font-semibold text-ink">{p.label}</span>
              <span className="text-[15px] text-muted">{p.about}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
