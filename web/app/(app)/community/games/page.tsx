import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { Hint, LoadFailed, NotOnYet } from "@/components/community/view";
import { place } from "@/lib/community";
import { gameEvents } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Fan judging and fantasy" };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Shows on HorseGPT with games: pick a fantasy stable before it starts; score runs and compare once results are in.
export default async function GamesPage() {
  const ev = await gameEvents();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Fan judging and fantasy" sub="Play along at shows. Just for fun: no money and no prizes." />
      <div className="mb-5"><Hint>Fantasy: before a show starts, pick up to 5 runs within 100 points; points come from the official results. Fan judging: score each run yourself, then see how you compare with the judges.</Hint></div>
      {ev.state === "missing" ? <NotOnYet what="Games" icon="flag" /> : ev.state === "error" ? <LoadFailed what="Shows" href="/community/games" /> : ev.rows.length === 0 ? (
        <EmptyState icon="flag" title="No shows with games right now" body="Shows show up here when their producer publishes them on HorseGPT with entries." action={{ label: "See events", href: "/events" }} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Shows">
          {ev.rows.map((e) => {
            const upcoming = e.starts_on > today;
            return (
              <li key={e.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <h2 className="text-[17.5px]"><Link href={`/community/games/${e.id}`} className="text-ink no-underline hover:underline">{e.name}</Link></h2>
                <p className="text-[15px] text-muted">{[`${day(e.starts_on)}${e.ends_on && e.ends_on !== e.starts_on ? `–${day(e.ends_on)}` : ""}`, place(e.city, e.state), `${e.runs} ${e.runs === 1 ? "run" : "runs"}`].filter(Boolean).join(" · ")}</p>
                <p className="flex flex-wrap gap-1.5">
                  {upcoming ? <Badge tone="teal">Fantasy picks open</Badge> : <Badge>Picks closed</Badge>}
                  {e.results_in && <Badge tone="ok">Results in</Badge>}
                  {e.my_team && <Badge tone="gold">Your stable is in</Badge>}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
