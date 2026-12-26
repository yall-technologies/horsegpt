import type { ReactNode } from "react";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { TABS, type TabKey } from "../config/tabs";
import { NoBets } from "./no-bets";

/** The title, the no-bets line and the tabs every main race screen shares. */
export function RaceFrame({ title, sub, action, tab, children }: { title: string; sub?: ReactNode; action?: ReactNode; tab: TabKey; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[1000px] gap-4 [&>*]:min-w-0">
      <div><PageHeader title={title} sub={sub} action={action} /><NoBets /></div>
      <Tabs label="Race picks" current={tab} items={[...TABS]} />
      {children}
    </div>
  );
}
