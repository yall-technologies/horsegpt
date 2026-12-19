import type { Metadata } from "next";
import Link from "next/link";
import { AreaTile } from "@/components/care/area-icon";
import { TzCookie } from "@/components/care/tz-cookie";
import { ToolsCards } from "@/components/riding/tools-cards";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { AREAS } from "@/lib/areas";
import { addDays, shortDate, todayIn } from "@/lib/care-dates";
import { areaSummaries } from "@/lib/data/calendar";
import { chatHref } from "@features/chat-ai/domain/helper-pick";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "All areas" };

// All 21 areas of caring for horses and running a barn, each with what's coming up and its helper.
export default async function AllAreasPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const { byArea, failed } = await areaSummaries(today, addDays(today, 30), tz);
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="All areas"
        sub="Every part of caring for horses and running a barn, in one place. Each area has a helper that asks you questions and puts dates on the one calendar." />
      <p className="-mt-2 mb-5 text-[16px] text-muted md:text-[15px]">21 areas. Upcoming counts are for the next 30 days.</p>
      {failed && (
        <p role="alert" className="mb-4 flex items-center gap-2 rounded-[12px] border border-error-line bg-error-soft p-3">
          <Icon name="alert" className="text-error" />Upcoming counts didn&apos;t load, so every area may show nothing coming up. <Link href="/areas">Try again</Link>
        </p>
      )}
      <ToolsCards />
      <h2 className="mb-3">All 21 areas</h2>
      <ul className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {AREAS.map((a) => {
          const s = byArea.get(a.slug);
          return (
            <li key={a.slug} className="grid content-between gap-3 rounded-[16px] border border-line bg-card p-4">
              <div>
                <h2 className="flex items-center gap-3 text-[17.5px]">
                  <AreaTile area={a.slug} size={44} />
                  <Link href={`/areas/${a.slug}`} className="inline-flex min-h-11 items-center text-ink no-underline hover:text-ink hover:underline">{a.name}</Link>
                </h2>
                <p className="mt-2.5 line-clamp-2 text-[16px] text-muted md:text-[15px]">{a.covers}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-0 flex-1 text-[16px] leading-snug md:text-[14.5px]">
                  {s ? (
                    <><span className="block font-semibold">{s.count} coming up</span>{s.next && <span className="block truncate text-muted">Next: {shortDate(s.next.on, today)}, {s.next.title}</span>}</>
                  ) : <span className="text-muted">Nothing coming up</span>}
                </p>
                <Link href={chatHref(a.slug, "", null)} className={buttonClass("secondary", "sm")}>{a.askLabel}</Link>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
