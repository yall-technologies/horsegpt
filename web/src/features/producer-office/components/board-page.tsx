import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { liveNumbers } from "@core/policy/live";
import { ErrorState } from "@core/ui/error-state";
import { LiveRefresh } from "@/components/events/live-refresh";
import { fmtTime } from "@/lib/producer-core";
import { boardClass, boardData } from "../data/board-read";
import { boardFrom, type Board, type BoardRow } from "../domain/board-groups";
import { BoardScreenTools } from "./board-screen-tools";

export const boardMetadata: Metadata = { title: "Big-screen board" };

/** Who is up and the leaders, made to be read from across an arena. It shows only what the live board already shows members. */
export async function BoardPage({ params }: { params: Promise<{ classId: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const { classId } = await params;
  const { k, failed } = await boardClass(classId);
  if (!k && !failed) notFound();
  const [data, set] = await Promise.all([boardData(classId), liveNumbers(["producer_board_seconds", "producer_board_places"])]);
  return (
    <main id="main" className="grid min-h-dvh content-start gap-5 bg-main p-4 text-ink md:p-8">
      <LiveRefresh seconds={set.producer_board_seconds} />
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[18px] text-muted md:text-[24px]">{k?.events?.name}</p>
          <h1 className="long-text text-[30px] leading-tight md:text-[48px]">{k?.name ?? "Board"}</h1>
        </div>
        {k?.events && <Link href={`/event/${k.events.id}`} className="inline-flex min-h-11 items-center underline">Event page</Link>}
        <BoardScreenTools />
      </header>
      {failed || data.failed ? <ErrorState title="The board can't be read right now" body="It tries again by itself." />
        : <BoardBody b={boardFrom(data.rows, { places: set.producer_board_places, cutoffs: data.cutoffs, scores: data.scores })} />}
    </main>
  );
}

function BoardBody({ b }: { b: Board }) {
  const next = [["Up now", b.up], ["On deck", b.onDeck], ["In the hole", b.inTheHole]] as const;
  if (!b.up && !b.divisions.length) return <p className="text-[22px]">The draw isn&apos;t posted yet. It shows here as soon as the office draws this class.</p>;
  return (
    <>
      {b.up && <ul aria-label="Who is next" className="grid gap-3 md:grid-cols-3">{next.map(([label, r], i) => r && <NextUp key={label} label={label} r={r} first={i === 0} />)}</ul>}
      {!b.up && <p className="text-[24px] font-semibold">Every run is in.</p>}
      {b.timeToBeat != null && <p className="text-[22px] md:text-[30px]"><span>Time to beat</span> <strong className="num">{fmtTime(b.timeToBeat)}</strong></p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {b.divisions.map((d, i) => (
          <section key={d.name || i} aria-labelledby={`bd-${i}`} className="rounded-[16px] border border-line bg-card p-4">
            <h2 id={`bd-${i}`} className="text-[24px] md:text-[30px]">{d.name || "Leaders"}</h2>
            <ol className="grid">
              {d.leaders.map((l) => (
                <li key={l.key} className="flex items-baseline gap-3 border-t border-line py-2 text-[19px] md:text-[24px]">
                  <span className="num w-12 shrink-0 whitespace-nowrap font-bold">{l.place}</span>
                  <span className="long-text min-w-0 flex-1">{l.rider} <span className="text-muted">on {l.horse}</span></span>
                  <strong className="num">{l.mark}</strong>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}

function NextUp({ label, r, first }: { label: string; r: BoardRow; first: boolean }) {
  return (
    <li className={`rounded-[16px] border-2 p-4 ${first ? "border-teal bg-teal-soft" : "border-line bg-side"}`}>
      <p className="text-[18px] font-semibold">{label} <span className="num">#{r.draw_position}</span></p>
      <p className={`long-text font-bold leading-tight ${first ? "text-[32px] md:text-[44px]" : "text-[24px] md:text-[30px]"}`}>{r.rider_name}</p>
      <p className="long-text text-[20px] md:text-[26px]">{r.horse_name}</p>
    </li>
  );
}
