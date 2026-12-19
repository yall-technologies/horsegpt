import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { publicEventView } from "../data/statbook-read";
import { day, usd } from "../components/format";
import { track } from "../data/telemetry";

// R12 (W16): the public results page of one event, at a share link. Anyone can open it, signed in or not, while the
// event's page is public and not paused (the database decides). Youth initials follow each rider's own choice.
export async function publicEventMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await publicEventView((await params).slug);
  return { title: r.rows[0] ? `${r.rows[0].event_name} results` : "Results" };
}

export async function PublicEventPage({ params }: { params: Promise<{ slug: string }> }) {
  track("public_event_views", "view");
  const r = await publicEventView((await params).slug);
  const head = r.rows[0];
  if (!head) return <main className="mx-auto max-w-[900px] p-5"><EmptyState icon="trophy" title="No results here" body="This results page isn't public, is paused, or the link is wrong." /></main>;
  const classes = new Map<string, typeof r.rows>();
  for (const l of r.rows) { const k = [l.class_name, l.division, l.go_round].filter(Boolean).join(" · ") || "Results"; classes.set(k, [...(classes.get(k) ?? []), l]); }
  return (
    <main className="mx-auto grid max-w-[900px] gap-5 p-5">
      <header><h1 className="text-[28px]">{head.event_name}</h1><p className="text-muted">{[day(head.starts_on), head.city].filter(Boolean).join(" · ")}{head.as_of ? ` · as of ${day(head.as_of)}` : ""}</p></header>
      {[...classes].map(([name, lines]) => (
        <section key={name} className="rounded-[16px] border border-line bg-card p-4" aria-label={name}>
          <h2 className="text-[19px]">{name}</h2>
          <ol className="divide-y divide-line">{lines.map((l, i) => (
            <li key={`${name}-${i}`} className="flex min-h-12 flex-wrap items-center gap-x-4 py-2">
              <span className="w-10 num">{l.place ?? "–"}</span>
              <span className="min-w-0 flex-1">{l.rider_name ?? "Rider"}{l.horse_name ? ` on ${l.horse_name}` : ""}</span>
              <span className="num">{l.time_text ?? l.no_time_code ?? (l.score != null ? String(l.score) : "")}</span>
              <span className="num">{l.money_cents ? usd(l.money_cents / 100) : ""}</span>
            </li>
          ))}</ol>
        </section>
      ))}
    </main>
  );
}
