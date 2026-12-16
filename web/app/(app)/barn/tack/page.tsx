import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { TackBoard } from "@/components/barn/tack-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listGear, photoLinks } from "@/lib/data/gear";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Tack and equipment" };

export default async function TackPage() {
  const tz = await getTz();
  const [t, horses] = await Promise.all([listGear(), listHorses()]);
  const links = await photoLinks(t.rows.flatMap((g) => g.photos));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Tack and equipment" sub="Saddles, bridles, blankets, trailer and truck: photos, value, fit, repairs, who borrowed what, and service dates." />
      <BarnTabs current="tack" />
      {t.state === "missing" ? <NotSwitchedOn what="Tack" />
        : t.state === "error" && t.rows.length === 0 ? <ErrorState title="Your tack didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <TackBoard items={t.rows} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} photos={Object.fromEntries(links)} />}
    </>
  );
}
