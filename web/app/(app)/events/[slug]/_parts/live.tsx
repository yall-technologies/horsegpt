import { type EventPage, type Live } from "@/lib/data/events";
import { ARENA_STATUS, clock } from "@/lib/events-core";
import { buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { Field, TextInput } from "@/components/care/fields";

import { isMineInDraw, myDraws } from "@features/events-entries";
import { classRunTimes, Splits, UpNext } from "@features/events-entries/server";
import { Section } from "./section";

export async function LiveSection({ page, tz, follow, classById, run }: { page: EventPage; tz: string; follow: string; run: { seconds: number; soon: number }; classById: Map<string, EventPage["classes"][number]> }) {
  const e = page.event;
  const f = follow.toLowerCase();
  const hit = (a: string | null, b: string | null) => Boolean(f) && [a, b].some((x) => x?.toLowerCase().includes(f));
  const times = new Map(await Promise.all(page.live.map(async (l) => [l.classId, await classRunTimes(l.classId)] as const)));
  return (
    <Section id="live" title="Live" sub={e.status === "live" ? "Updates every 30 seconds while the show runs." : "Draws and results posted by the show office."}>
      {e.arena_status && (
        <p role="status" className="flex items-center gap-2 rounded-[12px] border border-[#BFDDD8] bg-teal-soft px-4 py-3 font-semibold">
          <Icon name="flag" className="text-teal" />Arena: {ARENA_STATUS[e.arena_status] ?? e.arena_status}{e.arena_note ? `. ${e.arena_note}` : ""}
          {e.arena_status_at && <span className="ml-auto text-[14px] font-normal text-muted">as of {clock(e.arena_status_at, tz)}</span>}
        </p>
      )}
      {page.updates.length > 0 && (
        <ul className="grid gap-1" aria-label="Latest from the office">
          {page.updates.slice(0, 5).map((u) => (
            <li key={u.id} className="text-[15.5px]"><span className="text-muted num">{clock(u.created_at, tz)}</span> · {ARENA_STATUS[u.kind] ?? u.kind}{u.message ? `: ${u.message}` : ""}{u.class_id && classById.get(u.class_id) ? ` (${classById.get(u.class_id)!.name})` : ""}</li>
          ))}
        </ul>
      )}
      <UpNext draws={myDraws(page, run.seconds, new Date())} tz={tz} soon={run.soon} />
      <form method="get" role="search" aria-label="Find in the live board" className="flex flex-wrap items-end gap-2">
        <Field label="Follow a rider or horse" htmlFor="follow" className="min-w-0 flex-1"><TextInput id="follow" name="follow" defaultValue={follow} placeholder="Rider or horse name" autoComplete="off" /></Field>
        <button type="submit" className={buttonClass("secondary", "md")}>Follow</button>
      </form>
      {page.live.length === 0 && <p className="rounded-[12px] border border-line bg-card px-4 py-3">No draw posted yet. It shows here as soon as the office draws a class.</p>}
      {page.live.map((l: Live) => {
        const c = classById.get(l.classId);
        const results = (l.board ?? []).filter((b) => b.slot === "result");
        const upNext = (l.board ?? []).filter((b) => b.slot !== "result");
        const run = (position: number | null) => (position == null ? undefined : times.get(l.classId)?.get(position));
        return (
          <Card key={l.classId} className="grid gap-3">
            <h3 className="long-text">{c?.name ?? "Class"}</h3>
            {upNext.length > 0 && (
              <ul className="grid gap-2 md:grid-cols-3" aria-label="Up now, on deck, in the hole">
                {upNext.map((b) => (
                  <li key={`${b.slot}-${b.draw_position}`} className={`rounded-[12px] border px-3 py-2 ${hit(b.rider_name, b.horse_name) ? "border-gold bg-gold-soft" : "border-line bg-side"}`}>
                    <p className="text-[13.5px] font-semibold uppercase tracking-wide text-muted">{({ up_now: "Up now", on_deck: "On deck", in_the_hole: "In the hole" } as Record<string, string>)[b.slot] ?? b.slot}</p>
                    <p className="font-semibold">#{b.draw_position} {b.rider_name}</p><p className="text-[15px]">{b.horse_name}</p>
                    {b.slot === "up_now" && <Splits run={run(b.draw_position)} tz={tz} onCourse />}
                    {hit(b.rider_name, b.horse_name) && <p className="text-[13.5px] font-semibold text-gold-ink">Following</p>}
                  </li>
                ))}
              </ul>
            )}
            {results.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[15.5px]">
                  <caption className="sr-only">Results so far in {c?.name}</caption>
                  <thead><tr className="border-b border-line text-[14px] text-muted"><th scope="col" className="py-2 pr-3">Place</th><th scope="col" className="pr-3">Rider and horse</th><th scope="col" className="pr-3">Time</th><th scope="col">Back of leader</th></tr></thead>
                  <tbody>
                    {results.map((b, i) => (
                      <tr key={i} className={`border-b border-line ${hit(b.rider_name, b.horse_name) ? "bg-gold-soft" : ""}`}>
                        <td className="py-2 pr-3 font-semibold num">{b.place_label ?? "–"}{b.division ? ` (${b.division})` : ""}</td>
                        <td className="pr-3">{b.rider_name} · {b.horse_name}{hit(b.rider_name, b.horse_name) ? <span className="ml-1 text-[13.5px] font-semibold text-gold-ink">Following</span> : null}</td>
                        <td className="pr-3 num">{b.no_time_code ?? b.time_text ?? (b.time_seconds != null ? b.time_seconds.toFixed(3) : "–")}<Splits run={run(b.draw_position)} tz={tz} /></td>
                        <td className="num">{b.gap_seconds != null && b.gap_seconds > 0 ? `+${b.gap_seconds.toFixed(3)}` : b.gap_seconds === 0 ? "Leader" : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {l.draw.length > 0 && (
              <details open={!results.length && !upNext.length}>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">Order of go ({l.draw.length})</summary>
                <ol className="grid gap-1">
                  {l.draw.map((d) => (
                    <li key={d.draw_position} className={`flex flex-wrap gap-x-3 rounded-[10px] px-3 py-1.5 ${isMineInDraw(d, l.classId, page.entries) ? "border border-gold bg-gold-soft font-semibold" : hit(d.rider_name, d.horse_name) ? "bg-gold-soft font-semibold" : ""}`}>
                      {d.drag_before && <span className="basis-full text-[14px] text-muted">Drag</span>}
                      <span className="num">#{d.draw_position}</span><span>{d.rider_name} · {d.horse_name}</span>
                      {d.back_number && <span className="text-muted">Back #{d.back_number}</span>}
                      {d.ride_at && <span className="ml-auto text-muted num">{clock(d.ride_at, tz)}</span>}
                      {isMineInDraw(d, l.classId, page.entries) && <span className="text-[13.5px] text-gold-ink">You</span>}
                      {hit(d.rider_name, d.horse_name) && <span className="text-[13.5px] text-gold-ink">Following</span>}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </Card>
        );
      })}
    </Section>
  );
}
