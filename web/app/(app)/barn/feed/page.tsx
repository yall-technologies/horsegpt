import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { FeedBoard, FeedPlans } from "@/components/barn/feed-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { dayTitle, todayIn } from "@/lib/care-dates";
import { feedBoard, listFeedPlans } from "@/lib/data/barn";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Feed board" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const plansView = view === "plans";
  const tz = await getTz();
  const today = todayIn(tz);
  const [board, plans, horses] = await Promise.all([feedBoard(today), listFeedPlans(), plansView ? listHorses() : Promise.resolve({ rows: [], failed: false })]);
  const missing = board.state === "missing" || plans.state === "missing";
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title={plansView ? "Feed plans" : "Feed board"} sub={plansView ? "What each horse gets at each feeding." : `${dayTitle(today)}. Tick each horse when it's fed.`}
        action={plansView ? <ButtonLink href="/barn/feed">Back to the board</ButtonLink> : <div className="flex flex-wrap gap-2"><ButtonLink href="/barn/feed?view=plans">Feed plans</ButtonLink><ButtonLink href="/tools/ration">Ration calculator</ButtonLink></div>} />
      <BarnTabs current="feed" />
      {missing ? <NotSwitchedOn what="The feed board" />
        : plansView ? (plans.state === "error" ? <ErrorState title="Feed plans didn't load." body="Reload the page to try again." /> : <FeedPlans plans={plans.rows} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} />)
        : board.state === "error" ? <ErrorState title="The feed board didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <FeedBoard rows={board.rows} hasPlans={plans.rows.length > 0} />}
    </>
  );
}
