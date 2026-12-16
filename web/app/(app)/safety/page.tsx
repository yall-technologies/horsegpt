import type { Metadata } from "next";
import Link from "next/link";
import { myBlocks, myReports } from "@/lib/data/support";
import { REASON_LABEL } from "@/lib/safety";
import { Card, ErrorState, PageHeader } from "@/components/ui";
import { BlockButton } from "@/components/block-button";

export const metadata: Metadata = { title: "Reports and blocks" };
const KIND: Record<string, string> = { profile: "A page", animal: "A horse", member: "A member" };
const STATUS: Record<string, { word: string; tone: string }> = {
  open: { word: "Waiting for review", tone: "bg-gold-soft text-gold-ink border-gold-line" },
  hidden: { word: "Reviewed: hidden from members", tone: "bg-ok-soft text-ok border-[#B9D8BF]" },
  no_action: { word: "Reviewed: left up", tone: "bg-soft text-ink border-line" },
};
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function Safety() {
  const [reports, blocks] = await Promise.all([myReports(), myBlocks()]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Reports and blocks" sub="What happened to the things you reported, and the members you blocked." />

      <section aria-labelledby="reports" className="mb-8 grid gap-3">
        <h2 id="reports">Your reports</h2>
        {reports.state === "error" ? <ErrorState title="Your reports didn't load" body="Reload the page to try again." />
          : reports.rows.length === 0 ? (
            <Card tone="cream"><p>You haven&rsquo;t reported anything. To report a page, a horse or a member, open it and tap <strong>Report</strong>.</p></Card>
          ) : (
            <ul className="grid gap-2">
              {reports.rows.map((r) => {
                const st = STATUS[r.status] ?? STATUS.open;
                return (
                  <li key={r.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold long-text">{r.target_label ?? KIND[r.target_kind] ?? "Something"}</span>
                      <span className={`ml-auto inline-flex rounded-[10px] border px-2.5 py-0.5 text-[13px] font-semibold ${st.tone}`}>{st.word}</span>
                    </p>
                    <p className="text-[15px] text-muted">{REASON_LABEL[r.reason] ?? r.reason} · sent <span className="tabular-nums">{day(r.created_at)}</span>
                      {r.resolved_at && <> · reviewed <span className="tabular-nums">{day(r.resolved_at)}</span></>}</p>
                  </li>
                );
              })}
            </ul>
          )}
        <p className="text-[15px] text-muted">A person reviews every report. You can send up to 10 a day. If anyone is in danger, call 911 first.</p>
      </section>

      <section aria-labelledby="blocked" className="mb-8 grid gap-3">
        <h2 id="blocked">Members you blocked</h2>
        {blocks.state === "error" ? <ErrorState title="Your block list didn't load" body="Reload the page to try again." />
          : blocks.rows.length === 0 ? (
            <Card tone="cream"><p>You haven&rsquo;t blocked anyone. To block someone, open their member page and tap <strong>Block</strong>. They aren&rsquo;t told.</p></Card>
          ) : (
            <ul className="grid gap-2">
              {blocks.rows.map((b) => (
                <li key={b.blocked} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="min-w-0 flex-1"><span className="font-semibold">{b.display_name}</span> <span className="text-muted tabular-nums">#{b.member_no}</span>
                    <span className="block text-[14px] text-muted">Blocked {day(b.created_at)}</span></span>
                  <BlockButton userId={b.blocked} back="/safety" blocked />
                </li>
              ))}
            </ul>
          )}
        <p className="text-[15px] text-muted">Blocking hides their pages and horses from you. Unblock any time.</p>
      </section>

      <Card tone="cream" className="grid gap-2">
        <h2 className="text-[17px]">Something else wrong?</h2>
        <p>Tell us about a problem, a wrong answer, or someone&rsquo;s behavior. <Link href="/support/new?topic=safety">Contact support</Link>.</p>
      </Card>
    </div>
  );
}
