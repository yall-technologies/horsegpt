import type { ReactNode } from "react";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveText } from "@core/policy/live";
import { ButtonLink, EmptyState, ErrorState, PageHeader, Tabs } from "@core/ui";

const TABS = [{ key: "papers", label: "Papers", href: "/deal-papers" }, { key: "plans", label: "Care plans", href: "/deal-papers/care-plans" }, { key: "signs", label: "State signs", href: "/deal-papers/signs" }] as const;
export type Tab = (typeof TABS)[number]["key"];

/** The top and bottom of every DealPapers screen. tab: one of the main three; back: a page inside one. */
export async function PapersFrame({ title, sub, action, back, tab, children }: { title: string; sub?: ReactNode; action?: ReactNode; back?: { href: string; label: string }; tab?: Tab; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[860px]">
      {back && <p className="no-print"><ButtonLink href={back.href} variant="ghost" size="sm" icon="chevronLeft">{back.label}</ButtonLink></p>}
      <div className="no-print"><PageHeader title={title} sub={sub} action={action} /></div>
      {tab && <div className="no-print"><Tabs label="DealPapers" current={tab} items={[...TABS]} /></div>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">{children}</div>
      <p role="note" className="mt-6 border-t border-line pt-3 text-[14.5px] text-muted">{await liveText("papers_advice_note")}</p>
    </div>
  );
}
type PartSwitch = "papers_library" | "papers_care_plans" | "papers_state_signs";
/** True while the app and this part of it are switched on in Admin. */
export const partOn = async (part: PartSwitch) => (await Promise.all([readLiveFlag("app_contracts_legal"), readLiveFlag(part)])).every(Boolean);
export const PartOff = ({ name }: { name: string }) => <EmptyState icon="clock" title={`${name} is off right now`} body="Everything you saved is still here. It opens again as soon as it's switched on." />;
export const AdultsOnly = () => <EmptyState icon="shield" title="Papers are for adults" body="Your parent or guardian makes and signs papers for you." />;
export const Failed = ({ what }: { what: string }) => <ErrorState title={what} body="It may be a weak signal. Reload the page to try again." />;
