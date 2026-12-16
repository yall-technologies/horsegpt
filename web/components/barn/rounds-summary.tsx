import Link from "next/link";
import { Bar } from "@/components/riding/dialog";
import { Badge, Icon } from "@/components/ui";
import { dayShort } from "@/lib/care-dates";
import { hasPhotoFlag, plainNote, splitKey, type Missed, type RoundList, type RoundTick, type weeklyCompletion } from "@/lib/rounds";

const hmWords = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** A red notice for rounds that should be finished by now and are not. Says nothing when all is well. */
export function MissedAlert({ missed, link = true }: { missed: Missed[]; link?: boolean }) {
  if (missed.length === 0) return null;
  return (
    <section role="alert" aria-label="Missed rounds" className="grid gap-1 rounded-[16px] border-[1.5px] border-[#D9A5A0] bg-[#FBEDEC] p-4">
      <h2 className="flex items-center gap-2 text-[18px] text-[#9A2F26]"><Icon name="alert" size={20} />{missed.length === 1 ? "A round was missed" : `${missed.length} rounds were missed`}</h2>
      <ul className="grid gap-0.5">
        {missed.map((m) => (
          <li key={m.id}>{link ? <Link href="/barn/checklists">{m.name}</Link> : m.name}: due by {hmWords(m.due)}, {m.left} of {m.total} still to do</li>
        ))}
      </ul>
    </section>
  );
}

export function WeeklyCard({ weekly }: { weekly: ReturnType<typeof weeklyCompletion> }) {
  return (
    <section aria-label="Rounds this week" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 className="text-[18px]">Rounds done in the last 7 days</h2>
      {weekly.pct == null ? <p className="text-muted">No rounds were scheduled in the last 7 days.</p> : (
        <>
          <p className="num text-[24px] font-bold" data-testid="weekly-pct">{weekly.pct}%<span className="ml-2 text-[15px] font-normal text-muted">{weekly.done} of {weekly.total} items done</span></p>
          <Bar pct={weekly.pct} label={`Last 7 days: ${weekly.pct}% done`} tone={weekly.pct >= 90 ? "ok" : "teal"} />
          <ul className="flex flex-wrap gap-2">
            {weekly.days.map((d) => <li key={d.date}><Badge tone={d.pct == null ? undefined : d.pct >= 90 ? "ok" : d.pct >= 50 ? "teal" : "warn"}>{dayShort(d.date).split(",")[0]} {d.pct == null ? "none" : `${d.pct}%`}</Badge></li>)}
          </ul>
        </>
      )}
    </section>
  );
}

/** Who ticked what and when, newest first, for the last 14 days. */
export function HistoryList({ lists, ticks, horses, names, me, tz }: { lists: RoundList[]; ticks: RoundTick[]; horses: { id: string; name: string }[]; names: Map<string, string>; me: string | null; tz: string }) {
  const byList = new Map(lists.map((l) => [l.id, l]));
  const horseByCode = new Map(horses.map((h) => [h.id.replace(/-/g, "").slice(0, 12).toLowerCase(), h.name]));
  const rows = ticks.filter((t) => byList.has(t.checklistId)).sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
  if (rows.length === 0) return <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing has been ticked in the last 14 days.</p>;
  const days = [...new Set(rows.map((r) => r.onDate))].sort().reverse();
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }) : "");
  return (
    <div className="grid gap-4">
      {days.map((d) => (
        <section key={d} aria-label={dayShort(d)} className="grid gap-1">
          <h2 className="text-[17px]">{dayShort(d)}</h2>
          <ul className="divide-y divide-line rounded-[14px] border border-line bg-card">
            {rows.filter((r) => r.onDate === d).map((r, i) => {
              const l = byList.get(r.checklistId)!;
              const k = splitKey(r.itemKey);
              const item = l.items.find((x) => x.key === k.item)?.label ?? k.item;
              const horse = k.horse ? horseByCode.get(k.horse) ?? "a horse" : null;
              return (
                <li key={`${r.itemKey}${i}`} className="flex flex-wrap items-baseline gap-x-3 px-3 py-2">
                  <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{item}</span>{horse ? `: ${horse}` : ""} <span className="text-muted">({l.name})</span>
                    {r.different && <Badge tone="warn" className="ml-2">Something was different</Badge>}
                    {r.note && <span className="block text-[15px] text-muted">{hasPhotoFlag(r.note) ? "Photo taken. " : ""}{plainNote(r.note)}</span>}</span>
                  <span className="text-[15px] text-muted">{r.doneBy ? (r.doneBy === me ? "You" : names.get(r.doneBy) ?? "A team member") : ""} {when(r.doneAt)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
