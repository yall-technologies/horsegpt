import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { ChecklistBoard } from "@/components/barn/checklist-board";
import { HistoryList, MissedAlert, WeeklyCard } from "@/components/barn/rounds-summary";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { dayTitle, todayIn } from "@/lib/care-dates";
import { me } from "@/lib/data/barn-team";
import { barnScope } from "@/lib/data/barn-scope";
import { myBarnId, nameMap, roundOverview } from "@/lib/data/barn-deep";
import { callName, listHorses } from "@/lib/data/care";
import { BarnChoice, roundSlots } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Daily checklists" };

export default async function ChecklistsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const history = view === "history";
  const tz = await getTz();
  const today = todayIn(tz);
  const [o, horses, meId, barn] = await Promise.all([barnScope().then((scope) => roundOverview(today, scope)), listHorses(), me(), myBarnId()]);
  const more = history ? null : await roundSlots();
  const names = history ? await nameMap(o.barnId ?? barn) : new Map<string, string>();
  const hs = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title={history ? "Who did what" : "Daily checklists"} sub={history ? "Every tick from the last 14 days." : `${dayTitle(today)}. Tick things off as you do them; it saves right away.`}
        action={history ? <ButtonLink href="/barn/checklists">Back to today</ButtonLink> : <ButtonLink href="/barn/checklists?view=history">Who did what</ButtonLink>} />
      <BarnTabs current="checklists" />
      <BarnChoice />
      {o.state === "missing" ? <NotSwitchedOn what="Daily checklists" />
        : o.state === "error" && o.lists.length === 0 ? <ErrorState title="Your checklists didn't load." body="It may be a weak signal. Reload the page to try again." />
        : history ? <HistoryList lists={o.lists} ticks={o.ticks} horses={hs} names={names} me={meId} tz={tz} />
        : (
          <div className="grid gap-5">
            <MissedAlert missed={o.missed} link={false} />
            <ChecklistBoard lists={o.lists} ticks={o.ticks} horses={hs} horsesOf={o.horsesOf} today={today} {...more} barn={o.barnId ?? barn} />
            {o.lists.length > 0 && <WeeklyCard weekly={o.weekly} />}
          </div>
        )}
    </>
  );
}
