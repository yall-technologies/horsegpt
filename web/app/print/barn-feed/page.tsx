import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { TIMES, TIME_LABEL } from "@/lib/barn-shared";
import { currentStays } from "@/lib/barn-map";
import { dayTitle, todayIn } from "@/lib/care-dates";
import { clockWords, FEED_DUE, feedLineWords } from "@/lib/feed-deep";
import { feedBoard, listAssignments, listPlaces } from "@/lib/data/barn";
import { barnScope } from "@/lib/data/barn-scope";
import { feedInfo } from "@/lib/data/barn-deep";
import { workBarn } from "@/lib/data/work-barn";
import { getMe } from "@core/supabase/server";
import { Photo } from "@core/ui";
import { FilterLinks, fileLinks, placeSites } from "@features/barn-manager/server";
import { barnOn } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Feed chart" };

// Print-friendly feed chart: one sheet for the whole barn (?view=sheet) or one stall card per horse (?view=cards). No app frame.
export default async function PrintFeed({ searchParams }: { searchParams: Promise<{ view?: string; site?: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  if (!(await barnOn())) redirect("/barn");
  const { view, site = "" } = await searchParams;
  const cards = view === "cards";
  const tz = await getTz();
  const today = todayIn(tz);
  const barn = await workBarn();
  const board = await feedBoard(today, await barnScope());
  const info = await feedInfo(today, board.rows);
  const photos = await fileLinks(cards ? board.rows.flatMap((r) => r.items.map((i) => i.photo)) : []);
  const [places, stays, at] = barn ? await Promise.all([listPlaces(barn.id), listAssignments(barn.id), placeSites(barn.id)]) : [{ rows: [] }, { rows: [] }, { sites: [], siteOf: new Map<string, string | null>() }];
  const cur = currentStays(stays.rows, today);
  const placeName = new Map(places.rows.map((p) => [p.id, p.name]));
  const times = TIMES.filter((t) => board.rows.some((r) => r.time === t));
  const horses = [...new Map(board.rows.map((r) => [r.animalId, r.name])).entries()].filter(([id]) => !site || at.siteOf.get(cur.get(id)?.placeId ?? "") === site).sort((a, b) => a[1].localeCompare(b[1]));
  const cell = (id: string, t: string) => board.rows.find((r) => r.animalId === id && r.time === t);
  const here = (v: string, s: string) => `/print/barn-feed?view=${v}${s ? `&site=${s}` : ""}`;
  const where = (id: string) => placeName.get(cur.get(id)?.placeId ?? "") ?? null;
  return (
    <main id="main" className="mx-auto grid max-w-[1000px] gap-4 bg-white p-6 text-ink print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/barn/feed" className="underline">Back to the feed board</Link>
        <Link href={here(cards ? "sheet" : "cards", site)} className="underline">{cards ? "Whole-barn sheet" : "One card per horse"}</Link>
        <PrintButton />
        {at.sites.length > 1 && <FilterLinks label="Location" items={[{ key: "", label: "All locations" }, ...at.sites]} current={site} href={(s) => here(cards ? "cards" : "sheet", s)} />}
      </div>
      {horses.length === 0 ? <p>{site ? "No horse with a feed plan lives at this location." : "No feed plans yet. Set them up on the feed board first."}</p> : !cards ? (
        <>
          <header><h1 className="text-[26px]">{barn?.name ?? "Barn"}: feed chart</h1><p className="text-muted">{dayTitle(today)}</p></header>
          <table className="w-full border-collapse text-left text-[15px]" aria-label="Feed chart">
            <thead><tr><th className="border border-ink p-2">Horse</th>{times.map((t) => <th key={t} className="border border-ink p-2">{TIME_LABEL[t]} ({clockWords((FEED_DUE[t] ?? ""))})</th>)}</tr></thead>
            <tbody>
              {horses.map(([id, name]) => (
                <tr key={id} className="break-inside-avoid">
                  <th scope="row" className="border border-ink p-2 align-top">{name}{where(id) && <span className="block font-normal text-muted">{where(id)}</span>}</th>
                  {times.map((t) => {
                    const c = cell(id, t);
                    return (
                      <td key={t} className="border border-ink p-2 align-top">
                        {c ? <ul>{c.items.map((i, k) => <li key={k}>{feedLineWords(i)}</li>)}</ul> : null}
                        {c && (info.changes[c.planId] ?? []).map((x) => <p key={x.text} className="font-bold">{x.text}</p>)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        horses.map(([id, name]) => (
          <section key={id} aria-label={`Stall card for ${name}`} className="break-inside-avoid border-2 border-ink p-5 print:break-after-page">
            <h1 className="text-[34px]">{name}</h1>
            <p className="mb-3 text-[18px] text-muted">{where(id) ?? "No stall set"} · printed {dayTitle(today)}</p>
            {times.map((t) => {
              const c = cell(id, t);
              if (!c) return null;
              return (
                <div key={t} className="mb-3">
                  <h2 className="text-[20px]">{TIME_LABEL[t]}</h2>
                  <ul className="list-disc pl-6 text-[20px]">{c.items.map((i, k) => <li key={k} className="break-inside-avoid">{feedLineWords(i)}{i.photo && photos[i.photo] && <Photo src={photos[i.photo]} alt={`Photo of ${i.product}`} className="my-1 block h-28 w-28 rounded-[8px] border border-line object-cover" />}</li>)}{c.items.length === 0 && <li>Nothing</li>}</ul>
                  {(info.changes[c.planId] ?? []).map((x) => <p key={x.text} className="text-[18px] font-bold">{x.text}</p>)}
                </div>
              );
            })}
          </section>
        ))
      )}
    </main>
  );
}
