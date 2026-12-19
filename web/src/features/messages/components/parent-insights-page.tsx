import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { safetyReads } from "../services/safety-reads";

export const parentInsightsMetadata: Metadata = { title: "Messages insights" };

const KIND: Record<string, string> = { chats: "Chats", groups: "Groups", calls: "Calls" };

// /messages/parent/[teen]: for a linked parent only. Time in Messages by kind, and each new contact with trust
// signals (when they joined, people in common, who follows whom). The parent already reads every message.
export async function ParentInsightsPage({ params }: { params: Promise<{ teen: string }> }) {
  const { teen } = await params;
  const back = <Link href="/settings" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Settings</Link>;
  const r = isUuid(teen) ? await safetyReads({ teen }) : null;
  if (!r?.insights) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="shield" title="Insights aren't here" body="Only a linked parent sees these." /></div>;
  const totals = Object.keys(KIND).map((k) => ({ k, m: r.insights!.time.filter((t) => t.kind === k).reduce((s, t) => s + t.minutes, 0) }));
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}</div>
      <h1 className="text-[24px]">Messages insights</h1>
      <p className="text-muted">The last {r.insights.days} days.</p>
      <section aria-label="Time in Messages" className="grid grid-cols-3 gap-2">
        {totals.map((t) => <div key={t.k} className="grid rounded-[14px] border border-line bg-card p-3"><span className="num text-[24px] font-bold">{t.m}</span><span className="text-muted">minutes in {KIND[t.k]}</span></div>)}
      </section>
      <section aria-label="New contacts" className="grid gap-2">
        <h2 className="text-[18px]">New contacts</h2>
        {r.insights.new_contacts.length === 0 ? <p className="text-muted">No new contacts.</p> : (
          <ul className="grid gap-2">{r.insights.new_contacts.map((c) => (
            <li key={c.user_id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
              <span className="font-semibold">{c.name}</span>
              <span className="text-[14.5px] text-muted">{c.mutual_follows} people in common · {c.groups_in_common} groups in common · {c.follows_teen ? "Follows them" : "Doesn't follow them"}</span>
            </li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}
