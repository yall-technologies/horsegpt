import type { ReactNode } from "react";
import { barnFlag, barnOn } from "../data/barn-on";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import type { BarnView } from "../data/barn";
import { screenOf, type Need } from "../domain/screens";
import { BarnPicker } from "./barn-picker";
import { BarnWaiting } from "./barn-waiting";

const NEEDS: Record<Exclude<Need, "any">, string> = {
  team: "Only the barn's team can open this.", edit: "Only people who can edit at this barn can open this.", manage: "Only the owner or a manager can open this.",
  money: "Only people with money access at this barn can open this.", owner: "Only the owner can open this.",
};

/** What stands in the way of a screen, if anything: no barn, the wrong role, or the part is switched off. */
async function blocked(view: BarnView, key: string): Promise<ReactNode> {
  const screen = screenOf(key);
  if (!(await barnOn())) return <NotSwitchedOn what="Barn" />;
  if (screen?.flag && !(await barnFlag(screen.flag))) return <NotSwitchedOn what={screen.label} />;
  if (view.state === "missing") return <NotSwitchedOn what="Barn care" />;
  if (view.state === "error") return <ErrorState title="Your barns didn't load." body="It may be a weak signal. Reload the page to try again." />;
  if (!view.barn) return <EmptyState icon="farm" title="You're not at a barn yet" body="Open the invite link a barn sent you, or make a farm page to start your own." action={{ label: "Make a farm page", href: "/profiles" }} />;
  const need = screen?.need ?? "any";
  return need === "any" || view.can[need] ? null : <EmptyState icon="lock" title="This one isn't yours to open" body={NEEDS[need]} />;
}

/** The top of every barn screen: title, tabs, which barn, and a plain word when the screen can't open. */
export async function BarnFrame({ view, screen, title, sub, action, children }: { view: BarnView; screen: string; title?: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  const stop = await blocked(view, screen);
  const info = screenOf(screen);
  return (
    <>
      <TzCookie current={view.tz} />
      <PageHeader title={title ?? info?.label ?? ""} sub={sub ?? info?.about} action={stop ? undefined : action} />
      <BarnTabs current={screen} />
      <BarnWaiting />
      <BarnPicker barns={view.barns.map((b) => ({ id: b.barn_id, name: b.name }))} current={view.barn?.barn_id ?? ""} />
      {/* Room at the end, so the round Ask AI button never sits on the last button. */}
      <div className="md:pb-14">{stop ?? children}</div>
    </>
  );
}
