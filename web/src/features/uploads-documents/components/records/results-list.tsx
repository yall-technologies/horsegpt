import Link from "next/link";
import type { ResultRow } from "../../domain/extract-core";
import { dollars, ordinal, shortDate } from "../../domain/extract-core";
import { eventStatus, runTime, type EventCard, type HorseResults } from "@/lib/results-core";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { SourceTag } from "./source-tag";
import { TrustChip } from "./trust-chip";
import { trustOfResult } from "@/lib/community-core";
import { WrongButton } from "@/components/community/wrong-sheet";
import { YEAR_CHARS } from "@core/config/units";

const STATUS_WORDS: Record<ResultRow["status"], string> = {
  official: "Official", corrected: "Corrected", unofficial: "Unofficial", "from-upload": "From your upload", "added-by-rider": "Added by rider", confirmed: "You confirmed",
};

// One horse's results across producers: totals at the top, then each run with a big time (or place).
export function ResultHistory({ group, limit }: { group: HorseResults; limit?: number }) {
  const rows = limit ? group.rows.slice(0, limit) : group.rows;
  const since = group.since?.slice(0, YEAR_CHARS);
  return (
    <section aria-labelledby={`h-${group.horse}`} className="rounded-[16px] border border-line bg-card">
      <header className="flex flex-wrap items-end gap-x-4 gap-y-1 border-b border-line px-4 py-3.5 md:px-5">
        <h2 id={`h-${group.horse}`} className="text-[20px] long-text">
          {group.recordId ? <Link href={`/records/${group.recordId}`} className="text-ink">{group.horse}</Link> : group.horse}
        </h2>
        <p className="text-[16px] font-semibold num">
          {group.runs} {group.runs === 1 ? "result" : "results"}, {group.won ? `${dollars(group.won)} won` : "no money won"}
          <span className="font-normal text-muted"> in HorseGPT data{since ? ` since ${since}` : ""}</span>
        </p>
      </header>
      <ol className="divide-y divide-line">
        {rows.map((r) => <ResultItem key={r.id} r={r} horse={group.horse} />)}
      </ol>
      {limit && group.rows.length > limit && (
        <p className="border-t border-line px-4 py-3 text-[15px] md:px-5">
          {group.rows.length - limit} more. {group.recordId && <Link href={`/records/${group.recordId}?tab=results`}>See all {group.horse} results</Link>}
        </p>
      )}
    </section>
  );
}

function ResultItem({ r, horse }: { r: ResultRow; horse: string }) {
  const time = runTime(r.time);
  return (
    <li className="grid grid-cols-[84px_1fr] gap-x-3 px-4 py-3 md:grid-cols-[110px_1fr_auto] md:px-5">
      <div className="row-span-2 self-start">
        {time ? (
          <p className="text-[28px] font-bold leading-none tracking-[-0.02em] num md:text-[30px]">{time}<span className="sr-only"> seconds</span></p>
        ) : (
          <p className="text-[24px] font-bold leading-none num md:text-[26px]">{r.place != null ? `${r.tie ? "T-" : ""}${ordinal(r.place)}` : "—"}<span className="sr-only">{r.place == null ? "No placing listed" : " place"}</span></p>
        )}
        <p className="mt-1 text-[13px] text-muted">{time ? "run time" : "placing"}</p>
      </div>
      <div className="min-w-0">
        <p className="font-semibold long-text">{r.event}</p>
        <p className="text-[14.5px] text-muted">{[shortDate(r.date), r.city, r.producer].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5">
          {r.division?.split(" · ").map((d) => <Badge key={d} tone="neutral">{d}</Badge>)}
          {r.className && <span className="text-[14.5px] text-muted">{r.className}</span>}
          {time && r.place != null && <span className="text-[14.5px] font-semibold">{r.tie ? "T-" : ""}{ordinal(r.place)}</span>}
          {r.rider && <span className="text-[14.5px] text-muted">{r.division || r.className || (time && r.place != null) ? "· " : ""}{r.rider}</span>}
        </p>
      </div>
      <div className="col-start-2 mt-1.5 flex flex-wrap items-center gap-2 md:col-start-3 md:row-span-2 md:row-start-1 md:mt-0 md:flex-col md:items-end">
        <span className="text-[18px] font-bold num">{r.money ? dollars(r.money) : <span className="text-[15px] font-normal text-muted">No check</span>}</span>
        <SourceTag source={r.source} />
        <TrustChip level={trustOfResult(r)} />
        {r.source.label !== STATUS_WORDS[r.status] && <span className="flex gap-1 text-[13px] text-muted"><span>{STATUS_WORDS[r.status]}</span>{r.statusOn && <span className="num">{shortDate(r.statusOn)}</span>}</span>}
        <WrongButton className="-mx-2 md:-mr-2" target={{
          kind: "result", id: r.id, label: [horse, r.event, r.className].filter(Boolean).join(" · "), imported: r.source.kind === "registry",
          current: { placing: r.place != null ? `${r.tie ? "T-" : ""}${ordinal(r.place)}` : null, time: time, money: r.money ? dollars(r.money) : null, date: shortDate(r.date) || null, rider: r.rider, horse },
        }} />
      </div>
    </li>
  );
}

const TONE_ICON = { live: "bell", closes: "calendar", open: "calendar", results: "ribbon", final: "check", upcoming: "calendar", past: "flag" } as const;

export function EventCardView({ e, now }: { e: EventCard; now?: Date }) {
  const s = eventStatus(e, now);
  const dates = e.startsOn ? (e.endsOn && e.endsOn !== e.startsOn ? `${shortDate(e.startsOn)} to ${shortDate(e.endsOn)}` : shortDate(e.startsOn)) : "Dates not posted";
  return (
    <li className="relative grid grid-cols-1 gap-2 rounded-[16px] border border-line bg-card p-4 hover:border-teal md:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={s.tone}><Icon name={TONE_ICON[s.key]} size={15} />{s.label}</Badge>
        {e.entered && <Badge tone="teal"><Icon name="check" size={15} />You&apos;re entered</Badge>}
      </div>
      <h3 className="text-[18px] long-text">
        <Link href={`/event/${e.id}`} className="text-ink no-underline hover:underline after:absolute after:inset-0 after:content-['']">{e.name}</Link>
      </h3>
      <p className="text-[15px] text-muted">{[dates, e.city, e.producer].filter(Boolean).join(" · ")}</p>
      {s.key === "closes" || s.key === "open" ? (
        <p className="text-[15px]"><strong>Entries close {new Date(e.entriesCloseAt!).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}</strong></p>
      ) : null}
      {e.source && <p className="text-[13.5px] text-muted">Source: {e.source}</p>}
      {(s.key === "results" || s.key === "final") && e.entered && (
        <Link href="/results" className="relative z-10 inline-flex min-h-12 items-center font-semibold text-teal-dark underline underline-offset-4">
          See your results<span className="sr-only"> from {e.name}</span>
        </Link>
      )}
    </li>
  );
}
