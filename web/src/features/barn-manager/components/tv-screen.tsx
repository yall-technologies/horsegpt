"use client";
import { useEffect, useState } from "react";
import { cx } from "@core/ui/cx";
import { TIMES, TIME_LABEL } from "@/lib/barn-shared";
import { readTv } from "../actions/tv";
import { clock, dots } from "../domain/say";
import { feedLineWords } from "@/lib/feed-deep";
import { feedRows, type TvBoard, type TvState } from "../domain/tv";

const SECOND = 1000;
const WAIT_SECONDS = 5;
const dayHere = () => new Date().toLocaleDateString("en-CA");
const timeHere = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Reads the board again and again. While a code waits to be typed it looks more often, so pairing feels instant. */
function useBoard(every: number) {
  const [now, setNow] = useState<TvState | null>(null);
  const [at, setAt] = useState("");
  const [old, setOld] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, on = true;
    const read = async () => {
      const next = await readTv(dayHere()).catch((): TvState => ({ state: "down" }));
      if (!on) return;
      if (next.state === "down") setOld(true); else { setNow(next); setAt(timeHere()); setOld(false); }
      timer = setTimeout(read, (next.state === "waiting" ? WAIT_SECONDS : every) * SECOND);
    };
    read();
    return () => { on = false; clearTimeout(timer); };
  }, [every]);
  return { now, at, old };
}

function Feeding({ board }: { board: TvBoard }) {
  const rows = feedRows(board), times = TIMES.filter((t) => board.feed.some((f) => f.time === t));
  if (!rows.length) return <p className="text-[28px] text-muted">No feed plans yet.</p>;
  return (
    <table className="w-full border-separate border-spacing-2 text-left" aria-label="Feed board">
      <thead><tr><th scope="col" className="w-[18%] text-[22px] text-muted">Horse</th>{times.map((t) => <th key={t} scope="col" className="text-[26px]">{TIME_LABEL[t]}</th>)}</tr></thead>
      <tbody>
        {rows.map((h) => (
          <tr key={h.id}>
            <th scope="row" className="align-top text-[30px] leading-tight">{h.name}{h.place && <span className="block text-[20px] font-normal text-muted">{h.place}</span>}</th>
            {times.map((t) => {
              const c = h.cells.find((x) => x.time === t);
              return (
                <td key={t} className={cx("rounded-[14px] border-2 p-3 align-top text-[24px] leading-snug", !c ? "border-line bg-soft text-muted" : c.fed ? "border-teal bg-teal-soft" : "border-line bg-card")}>
                  {c ? <><ul>{c.items.map((l, i) => <li key={i}>{feedLineWords(l)}</li>)}</ul><p className="mt-1 text-[20px] font-semibold">{c.fed ? "Fed" : "Not fed yet"}</p></> : "None"}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Turnout({ board }: { board: TvBoard }) {
  if (!board.turnout.length) return null;
  return (
    <section className="grid gap-3"><h2 className="text-[30px]">Turnout</h2>
      <ul className="grid gap-3 lg:grid-cols-2">
        {board.turnout.map((g) => (
          <li key={g.name} className="grid gap-1 rounded-[14px] border-2 border-line bg-card p-4">
            <p className="text-[26px] font-bold">{g.name}</p>
            <p className="text-[22px] text-muted">{dots(g.place, g.out && `out ${clock(g.out)}`, g.in && `in ${clock(g.in)}`)}</p>
            <p className="text-[24px]">{g.horses.join(", ")}</p>
            <p className="text-[22px] font-semibold">{g.kept_in ? `Staying in: ${g.kept_in}` : g.is_in ? "Back in" : g.is_out ? "Out now" : "Not out yet"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const Center = ({ children }: { children: React.ReactNode }) => <main id="main" className="grid min-h-dvh content-center justify-items-center gap-6 bg-white p-6 text-center text-ink">{children}</main>;

/** The screen a barn TV shows: a code until somebody pairs it, then the board, which keeps itself fresh. */
export function TvScreen({ every }: { every: number }) {
  const { now, at, old } = useBoard(every);
  if (!now) return <Center><p role="status" className="text-[28px]">{old ? "No connection yet. Trying again." : "Getting the board ready."}</p></Center>;
  if (now.state === "off") return <Center><h1 className="text-[40px]">Barn TVs are switched off</h1></Center>;
  if (now.state === "waiting") {
    return (
      <Center>
        <h1 className="text-[clamp(30px,5vw,40px)]">Connect this TV</h1>
        <p className="max-w-3xl text-[clamp(19px,3vw,26px)]">On your phone, open Barn settings, tap Connect a TV and type these letters.</p>
        <p className="num rounded-[20px] border-4 border-ink px-[4vw] py-4 text-[clamp(40px,10vw,96px)] font-bold tracking-[0.2em]" data-testid="tv-code" data-no-translate>{now.code}</p>
        <p className="text-[22px] text-muted">The board shows up here by itself.</p>
      </Center>
    );
  }
  if (now.state !== "on") return null;
  const fed = now.feed.filter((f) => f.fed).length;
  return (
    <main id="main" data-testid="barn-tv" className="grid min-h-dvh content-start gap-6 bg-white p-6 text-ink md:p-10">
      <header className="flex flex-wrap items-baseline gap-x-8 gap-y-1">
        <h1 className="text-[44px]">{now.barn}</h1>
        <p className="num text-[28px] font-semibold">{fed} of {now.feed.length} fed</p>
        <p role="status" className="ml-auto text-[22px] text-muted">{old ? `No connection. This is from ${at}.` : `Updated ${at}`}</p>
      </header>
      {now.notes.length > 0 && <ul aria-label="Watch these horses" className="grid gap-1 rounded-[14px] border-2 border-gold-line bg-gold-soft p-4 text-[26px]">{now.notes.map((n) => <li key={n.horse}><strong>{n.horse}:</strong> {n.note}</li>)}</ul>}
      <Feeding board={now} />
      <Turnout board={now} />
    </main>
  );
}
