import type { ReactNode } from "react";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";

const TABS = [{ key: "policies", label: "Policies", href: "/insurance" }, { key: "quotes", label: "Quote requests", href: "/insurance/quotes" }];

/** The line every insurance screen carries. An admin writes it. */
export async function AdviceNote() {
  return <p role="note" className="mt-6 border-t border-line pt-3 text-[14.5px] text-muted">{await liveText("insurance_advice_note")}</p>;
}
/** The top and bottom of every insurance screen. back: a page inside a policy; tab: one of the two main ones. */
export async function CoverFrame({ title, sub, action, back, tab, children }: {
  title: string; sub?: ReactNode; action?: ReactNode; back?: { href: string; label: string }; tab?: "policies" | "quotes"; children: ReactNode;
}) {
  const quotes = tab ? await readLiveFlag("insurance_quotes") : false;
  return (
    <>
      {back && <p className="no-print"><ButtonLink href={back.href} variant="ghost" size="sm" icon="chevronLeft">{back.label}</ButtonLink></p>}
      <PageHeader title={title} sub={sub} action={action} />
      {tab && quotes && <Tabs label="Insurance" current={tab} items={TABS} />}
      <div className="grid gap-6">{children}</div>
      <AdviceNote />
    </>
  );
}
