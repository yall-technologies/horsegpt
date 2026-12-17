"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/cx";
import { TIME_LABEL } from "@/lib/barn-shared";

export type TvCell = { planId: string; time: string; lines: { kind: string; text: string; soaked: boolean }[]; fed: boolean; fedBy: string | null; late: boolean; changes: string[] };
export type TvHorse = { id: string; name: string; place: string | null; cells: TvCell[] };

const KIND_WORD: Record<string, string> = { hay: "Hay", grain: "Grain", supplement: "Supplement", medication: "MEDICINE", water: "Water", other: "Other" };
const REFRESH_MS = 60_000;

/** The aisle TV: every horse by every feeding, big type, refreshes by itself every 60 seconds. */
export function FeedTv({ barn, horses, times, nowLabel, dateLabel }: { barn: string; horses: TvHorse[]; times: string[]; nowLabel: string; dateLabel: string }) {
  const router = useRouter();
  const [left, setLeft] = useState(60);
  useEffect(() => {
    const tick = setInterval(() => setLeft((n) => (n <= 1 ? 60 : n - 1)), 1000);
    const refresh = setInterval(() => router.refresh(), REFRESH_MS);
    return () => { clearInterval(tick); clearInterval(refresh); };
  }, [router]);
  const total = horses.flatMap((h) => h.cells).length, fed = horses.flatMap((h) => h.cells).filter((c) => c.fed).length;
  const late = horses.flatMap((h) => h.cells).filter((c) => c.late).length;
  return (
    <div data-testid="feed-tv" className="fixed inset-0 z-50 overflow-auto bg-white p-4 text-ink md:p-8">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-[34px] font-bold md:text-[44px]">{barn}: feeding</h1>
        <p className="text-[24px] text-muted">{dateLabel}, updated {nowLabel}</p>
        <p className="num text-[28px] font-semibold" data-testid="tv-count">{fed} of {total} fed</p>
        {late > 0 && <p className="rounded-[12px] bg-[#92261A] px-3 py-1 text-[24px] font-bold text-white">{late} late</p>}
        <a href="/barn/feed" className="ml-auto text-[18px] underline">Leave the TV screen</a>
      </header>
      {horses.length === 0 ? <p className="text-[28px] text-muted">No feeding plans yet.</p> : (
        <table className="w-full border-separate border-spacing-2 text-left">
          <thead>
            <tr>
              <th scope="col" className="w-[16%] text-[22px] text-muted">Horse</th>
              {times.map((t) => <th key={t} scope="col" className="text-[26px] font-bold">{TIME_LABEL[t]}</th>)}
            </tr>
          </thead>
          <tbody>
            {horses.map((h) => (
              <tr key={h.id}>
                <th scope="row" className="align-top text-[30px] font-bold leading-tight">{h.name}{h.place && <span className="block text-[20px] font-normal text-muted">{h.place}</span>}</th>
                {times.map((t) => {
                  const c = h.cells.find((x) => x.time === t);
                  if (!c) return <td key={t} className="rounded-[14px] bg-soft p-3 align-top text-[22px] text-muted">None</td>;
                  return (
                    <td key={t} className={cx("rounded-[14px] border-[3px] p-3 align-top", c.fed ? "border-[#7FB88A] bg-ok-soft" : c.late ? "border-[#92261A] bg-[#FBEDEC]" : "border-line bg-card")}>
                      <ul className="grid gap-0.5 text-[26px] leading-snug">
                        {c.lines.map((l, i) => (
                          <li key={i}><span className={cx("mr-2 text-[18px] font-bold uppercase", l.kind === "medication" ? "text-[#92261A]" : "text-muted")}>{KIND_WORD[l.kind] ?? l.kind}</span>{l.text}{l.soaked && <span className="ml-2 rounded-[8px] bg-teal-soft px-2 text-[20px] font-bold text-teal">SOAKED</span>}</li>
                        ))}
                        {c.lines.length === 0 && <li className="text-muted">Nothing today</li>}
                      </ul>
                      {c.changes.map((x) => <p key={x} className="mt-1 text-[22px] font-bold text-gold-ink">{x}</p>)}
                      <p className={cx("mt-1 text-[22px] font-semibold", c.fed ? "text-ok" : c.late ? "text-[#92261A]" : "text-muted")}>
                        {c.fed ? `Fed${c.fedBy ? ` by ${c.fedBy}` : ""}` : c.late ? "NOT FED: LATE" : "Not fed yet"}
                      </p>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-4 text-[18px] text-muted" aria-live="off">This screen updates by itself in {left} seconds.</p>
    </div>
  );
}
