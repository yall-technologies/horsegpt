import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { TackBoard } from "@/components/barn/tack-board";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { listTack } from "@/lib/data/barn";
import { callName, listHorses } from "@/lib/data/care";

export const metadata: Metadata = { title: "Tack and fit" };

export default async function TackPage() {
  const [t, horses] = await Promise.all([listTack(), listHorses()]);
  return (
    <>
      <PageHeader title="Tack and fit" sub="Saddles, bridles and blankets, and how each one fits." />
      <BarnTabs current="tack" />
      {t.state === "missing" ? <NotSwitchedOn what="Tack" />
        : t.state === "error" && t.rows.length === 0 ? <ErrorState title="Your tack didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <TackBoard items={t.rows} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} />}
    </>
  );
}
