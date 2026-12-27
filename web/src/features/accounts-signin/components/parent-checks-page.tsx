import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { checkParent } from "../actions/check-parent";
import type { ParentCheck } from "../domain/parent-links";
import { parentChecks } from "../services/parent-checks";
import { CareForm } from "./care-form";

export const parentChecksMetadata: Metadata = { title: "Parents to check (admin)" };
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Admin: adults who said they are a teen's parent. Nothing opens for them until one of us says yes here. */
export async function ParentChecksPage() {
  if (!(await getMe())?.isAdmin) notFound();
  const { rows, state } = await parentChecks();
  return (
    <>
      <PageHeader title="Parents to check" sub="A connected parent reads the teen's messages, so make sure before you connect them." />
      {state !== "ok" ? <ErrorState title="The list didn't load" body="Reload the page to try again." />
        : rows.length === 0 ? <EmptyState icon="check" title="Nobody is waiting" body="New ones show up here and in your notices." />
        : <ul className="grid gap-4">{rows.map((r) => <li key={r.id}><Check r={r} /></li>)}</ul>}
    </>
  );
}

const BLOCK = { teen: "The teen blocked this adult", adult: "The adult blocked this teen", both: "They blocked each other" } as const;

function Check({ r }: { r: ParentCheck }) {
  return (
    <Card className="grid gap-3">
      <p className="text-lg"><span className="font-semibold">{r.adult}</span> <span className="tabular-nums">#{r.adult_no}</span> {r.connected ? <span>is connected as the</span> : <span>says they are the</span>} <span>{r.relationship === "parent" ? "parent" : "legal guardian"}</span> <span>of</span> <span className="font-semibold">{r.teen}</span> <span className="tabular-nums">#{r.teen_no}</span></p>
      {r.connected && <p>They are still connected, and the adult can still read the teen&rsquo;s messages. Talk to them both, then leave it or end it.</p>}
      <div className="flex flex-wrap gap-2">
        {r.blocked_by && <Badge tone="danger">{BLOCK[r.blocked_by]}</Badge>}
        <Badge tone={r.same_last_name ? "ok" : "warn"}>{r.same_last_name ? "Same last name" : "Different last names"}</Badge>
        <Badge tone={r.invited_by_them ? "ok" : "neutral"}>{r.invited_by_them ? "They invited the teen" : "Didn't invite the teen"}</Badge>
        {r.reports > 0 && <Badge tone="danger">{`Reports about them: ${r.reports}`}</Badge>}
      </div>
      <p className="text-[15px] text-muted"><span>Member since</span> {day(r.adult_since)}. <span>Teens already connected:</span> {r.kids}. <span>Said yes on</span> {day(r.accepted_at)}.</p>
      <p className="flex flex-wrap gap-x-6"><Link href={`/admin/members?q=${r.adult_no}`} className="inline-flex min-h-12 items-center">Look up the adult</Link><Link href={`/admin/members?q=${r.teen_no}`} className="inline-flex min-h-12 items-center">Look up the teen</Link></p>
      <CareForm action={checkParent} fields={{ id: r.id, connected: r.connected ? "yes" : "no" }}>
        <div className="field"><label htmlFor={`why-${r.id}`}>How did you check? (saved in the log)</label><input id={`why-${r.id}`} name="reason" className="input" required minLength={3} maxLength={500} autoComplete="off" /></div>
        <div className="flex flex-wrap gap-2"><Button type="submit" variant="primary" name="answer" value="yes">{r.connected ? "Leave connected" : "Connect them"}</Button><Button type="submit" variant="danger" name="answer" value="no">{r.connected ? "End the connection" : "Refuse"}</Button></div>
      </CareForm>
    </Card>
  );
}
