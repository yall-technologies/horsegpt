import type { Metadata } from "next";
import Link from "next/link";
import { myBlocks, myReports } from "@features/admin-support/server";
import { listMutes } from "@/lib/data/social";
import { REASON_LABEL } from "../config/report-reasons";
import { MUTE_KIND_LABEL } from "../config/mute-kinds";
import { Card, ErrorState, PageHeader } from "@core/ui";
import { HiddenItems } from "./hidden-items";
import { BlockButton } from "./block-button";
import { MuteButton } from "@/components/social/toggle-forms";

const KIND: Record<string, string> = { profile: "A page", animal: "A horse", member: "A member", post: "A post", comment: "A comment", message: "A message" };
const OPEN = { word: "Waiting for review", tone: "bg-gold-soft text-gold-ink border-gold-line" };
const STATUS: Record<string, { word: string; tone: string }> = {
  open: OPEN,
  hidden: { word: "Reviewed: hidden from members", tone: "bg-ok-soft text-ok border-ok-line" },
  no_action: { word: "Reviewed: left up", tone: "bg-soft text-ink border-line" },
};
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export async function Safety() {
  const [reports, blocks, mutes] = await Promise.all([myReports(), myBlocks(), listMutes()]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Safety" sub="Your reports, the members you blocked or muted, who has your contact details, and what you're told about." />

      <nav aria-label="More safety settings" className="mb-8 grid gap-2 sm:grid-cols-2">
        <Link href="/safety/who-has-me" className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-soft">
          <span className="min-w-0 flex-1"><span className="block font-semibold">Who has me</span><span className="block text-[14.5px] text-muted">Farms and businesses that list you. Opt out of all.</span></span>
        </Link>
        <Link href="/notifications/settings" className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-soft">
          <span className="min-w-0 flex-1"><span className="block font-semibold">Notification settings</span><span className="block text-[14.5px] text-muted">What you&rsquo;re told about, in the app and by email.</span></span>
        </Link>
        <Link href="/parent" className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-soft">
          <span className="min-w-0 flex-1"><span className="block font-semibold">My kids</span><span className="block text-[14.5px] text-muted">For parents: messages, follows and child riders.</span></span>
        </Link>
      </nav>

      <section aria-labelledby="reports" className="mb-8 grid gap-3">
        <h2 id="reports">Your reports</h2>
        {reports.state === "error" ? <ErrorState title="Your reports didn't load" body="Reload the page to try again." />
          : reports.rows.length === 0 ? (
            <Card tone="cream"><p>You haven&rsquo;t reported anything. To report a post, comment, message, ad, group, page, horse or member, open it and tap <strong>Report</strong>.</p></Card>
          ) : (
            <ul className="grid gap-2">
              {reports.rows.map((r) => {
                const st = STATUS[r.status] ?? OPEN;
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
        <p className="text-[15px] text-muted">A person reviews every report. There&apos;s a limit on how many you can send in a day. If anyone is in danger, call 911 first.</p>
      </section>

      <HiddenItems />

      <section aria-labelledby="blocked" className="mb-8 grid gap-3">
        <h2 id="blocked">Members you blocked</h2>
        {blocks.state === "error" ? <ErrorState title="Your block list didn't load" body="Reload the page to try again." />
          : blocks.rows.length === 0 ? (
            <Card tone="cream"><p>You haven&rsquo;t blocked anyone. To block someone, open their member page and tap <strong>Block</strong>. They aren&rsquo;t told.</p></Card>
          ) : (
            <ul className="grid gap-2">
              {blocks.rows.map((b) => (
                <li key={b.blocked} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="min-w-0 flex-1"><span className="font-semibold">{b.display_name}</span>
                    <span className="block text-[14px] text-muted">Blocked {day(b.created_at)}</span></span>
                  <BlockButton userId={b.blocked} back="/safety" blocked />
                </li>
              ))}
            </ul>
          )}
        <p className="text-[15px] text-muted">Blocking hides their posts, pages and horses from you and stops messages both ways. Unblock any time.</p>
      </section>

      <section aria-labelledby="muted" className="mb-8 grid gap-3">
        <h2 id="muted">Muted</h2>
        {mutes.state === "error" ? <ErrorState title="Your mute list didn't load" body="Reload the page to try again." />
          : mutes.state === "missing" ? <Card tone="cream"><p>Muting isn&rsquo;t switched on yet.</p></Card>
          : mutes.rows.length === 0 ? (
            <Card tone="cream"><p>You haven&rsquo;t muted anyone. Muting quiets a person, page, group or private chat without blocking anyone. Open it and tap <strong>Mute</strong>. They aren&rsquo;t told.</p></Card>
          ) : (
            <ul className="grid gap-2">
              {mutes.rows.map((m) => (
                <li key={`${m.target_kind}-${m.target_id}`} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="min-w-0 flex-1">
                    {m.handle ? <Link href={`/members/${m.handle}`} className="font-semibold underline">{m.name}</Link>
                      : m.slug ? <Link href={`/${m.target_kind === "group" ? "groups" : "profiles"}/${m.slug}`} className="font-semibold underline">{m.name}</Link> : <span className="font-semibold">{m.name}</span>}
                    <span className="block text-[14px] text-muted">{MUTE_KIND_LABEL[m.target_kind]} · muted {day(m.created_at)}</span>
                  </span>
                  <MuteButton kind={m.target_kind} id={m.target_id} muted back="/safety" />
                </li>
              ))}
            </ul>
          )}
      </section>

      <Card tone="cream" className="grid gap-2">
        <h2 className="text-[17px]">Something else wrong?</h2>
        <p>Tell us about a problem, a wrong answer, or someone&rsquo;s behavior. <Link href="/support/new?topic=safety" className="underline">Contact support</Link>.</p>
      </Card>
    </div>
  );
}
