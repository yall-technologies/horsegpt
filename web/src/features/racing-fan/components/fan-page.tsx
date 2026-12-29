import Link from "next/link";
import { isUuid } from "@/lib/social-core";
import { readLiveFlag } from "@core/policy/live-flag";
import { Icon, PageHeader, Tabs } from "@core/ui";
import { fanEvents } from "../data/fan";
import { showDates } from "../domain/fan-dates";
import { FanBoard } from "./fan-board";
import { FanEvents } from "./fan-events";
import { FanJudge } from "./fan-judge";
import { FanStable } from "./fan-stable";
import { NoBets } from "./no-bets";

const LINK = "inline-flex min-h-12 items-center justify-self-start font-semibold underline";

// Fan judging and fantasy: points only, no money and no prizes. Points come from real, official results.
export async function FanPage({ searchParams }: { searchParams: Promise<{ event?: string; tab?: string; class?: string }> }) {
  const sp = await searchParams;
  const events = await fanEvents();
  const ev = isUuid(sp.event) ? events.rows.find((e) => e.id === sp.event) : undefined;
  if (!ev) {
    return (
      <div className="mx-auto grid max-w-[760px] grid-cols-1 gap-1">
        <PageHeader title="Fan games" sub="Pick a fantasy stable for a show, or score runs along with the judges. Points only: no money, no prizes." />
        <div className="mb-3 grid gap-1"><NoBets /><Link href="/race-picks" className={LINK}>Race picks</Link></div>
        {sp.event && events.state === "ok" && <p role="alert" className="error-box mb-3">That event isn&rsquo;t here. Pick one below.</p>}
        <FanEvents events={events} />
      </div>
    );
  }
  const tab = sp.tab === "board" ? "board" : sp.tab === "judge" ? "judge" : "fantasy";
  const base = `/fan?event=${ev.id}`;
  const shows = await readLiveFlag("race_shows");
  return (
    <div className="mx-auto grid max-w-[760px] grid-cols-1 gap-1">
      <Link href="/fan" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All events</Link>
      <PageHeader title={ev.name} sub={[showDates(ev), [ev.city, ev.state].filter(Boolean).join(", "), "Points only"].filter(Boolean).join(" · ")} />
      <div className="mb-1 grid gap-1">
        <NoBets />
        <div className="flex flex-wrap gap-x-5">
          <Link href="/race-picks" className={LINK}>Race picks</Link>
          {shows && <Link href={`/race-picks/shows?event=${ev.id}`} className={LINK}>Pick winners in this show&rsquo;s classes</Link>}
        </div>
      </div>
      <Tabs label="Fan games" current={tab} items={[
        { key: "fantasy", label: "My stable", href: base },
        { key: "board", label: "Leaderboard", href: `${base}&tab=board` },
        { key: "judge", label: "Judge along", href: `${base}&tab=judge` },
      ]} />
      {tab === "fantasy" ? <FanStable ev={ev} /> : tab === "board" ? <FanBoard ev={ev} /> : <FanJudge ev={ev} cls={isUuid(sp.class) ? sp.class : null} base={base} />}
    </div>
  );
}
