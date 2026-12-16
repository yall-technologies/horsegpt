import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { ChecklistBoard } from "@/components/barn/checklist-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { dayTitle, todayIn } from "@/lib/care-dates";
import { listChecklists, tickedOn } from "@/lib/data/barn";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Daily checklists" };

export default async function ChecklistsPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [lists, ticked] = await Promise.all([listChecklists(), tickedOn(today)]);
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Daily checklists" sub={`${dayTitle(today)}. Tick things off as you do them; it saves right away.`} />
      <BarnTabs current="checklists" />
      {lists.state === "missing" ? <NotSwitchedOn what="Daily checklists" />
        : lists.state === "error" && lists.rows.length === 0 ? <ErrorState title="Your checklists didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <ChecklistBoard lists={lists.rows} ticked={[...ticked]} />}
    </>
  );
}
