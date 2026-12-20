import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Icon, type IconName } from "@core/ui";
import { cx } from "@core/ui/cx";

const BARE_4 = 4;
const BARE_10 = 10;
export const when = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }) : "—";
export const day = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: s.length === BARE_10 ? "UTC" : "America/Chicago" }) : "—";
export const num = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("en-US"));
export const usd = (cents: number | null | undefined) =>
  cents == null ? "—" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: cents < 100 ? BARE_4 : 2 });

// A table, or a list of cards on a phone. Rows wrap; long text breaks instead of pushing the page wide.
export function DataTable({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) {
  return (
    // Focusable so keyboard users can scroll it sideways on a phone.
    <div className="overflow-x-auto rounded-[16px] border border-line bg-card" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full min-w-[640px] text-left text-[15px]">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-side text-[14px] text-muted">
          <tr>{head.map((h, i) => <th key={i} scope="col" className="px-3 py-2.5 font-semibold">{h || <span className="sr-only">Actions</span>}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export const td = "border-t border-line px-3 py-2.5 align-top";

// "Not built yet" for a section whose table or function doesn't exist: plain, not an error.
export function NotOnYet({ what, body, icon = "clock" }: { what: string; body?: ReactNode; icon?: IconName }) {
  return (
    <div className="grid justify-items-start gap-2 rounded-[16px] border border-line bg-side p-5">
      <p className="flex items-center gap-2 font-semibold"><Icon name={icon} className="text-muted" />{what} isn&rsquo;t switched on yet</p>
      <div className="text-muted">{body ?? "Nothing is wrong. This part of the database is still being built, so there's nothing to show yet."}</div>
    </div>
  );
}

// A count tile on the admin overview. Shows the real number, or says plainly why it can't.
export function StatTile({ label, n, state, href, sub, linkLabel }: {
  label: string; n: number | null | string; state: "ok" | "missing" | "error"; href?: string; sub?: ReactNode; linkLabel?: string;
}) {
  return (
    <div className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4">
      <p className="text-[14px] font-semibold text-muted">{label}</p>
      {state === "ok" ? <p className="text-[28px] font-bold leading-tight tabular-nums">{typeof n === "number" ? n.toLocaleString("en-US") : n}</p>
        : state === "missing" ? <p className="py-1 text-[15px] text-muted">Not switched on yet</p>
        : <p className="py-1 text-[15px] text-error" role="status">Could not load</p>}
      {sub && state === "ok" && <p className="text-[14px] text-muted">{sub}</p>}
      {href && <Link href={href} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold">{linkLabel ?? `Open ${label.toLowerCase()}`}</Link>}
    </div>
  );
}

const STATUS_TONE: Record<string, "neutral" | "ok" | "warn" | "danger" | "teal"> = {
  active: "ok", frozen: "warn", banned: "danger",
  ok: "teal", used: "ok", expired: "neutral", revoked: "neutral",
  open: "warn", hidden: "danger", no_action: "neutral",
  waiting: "teal", replied: "teal", closed: "neutral", in_progress: "teal", done: "ok", declined: "neutral",
};
const STATUS_WORD: Record<string, string> = {
  active: "Active", frozen: "On hold", banned: "Banned",
  ok: "Not used yet", used: "Joined", expired: "Expired", revoked: "Turned off",
  open: "Open", hidden: "Hidden", no_action: "Left up",
  waiting: "Waiting on member", replied: "Support replied", closed: "Closed", in_progress: "In progress", done: "Done", declined: "Declined",
};
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"} className={className}>{STATUS_WORD[status] ?? status}</Badge>;
}

// Filter links ("Open · Hidden · Left up") that keep their own address.
export function FilterLinks({ label, items, current }: { label: string; items: { key: string; label: string; href: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((i) => (
        <Link key={i.key} href={i.href} aria-current={i.key === current ? "page" : undefined}
          className={cx("inline-flex min-h-12 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
            i.key === current ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Section({ title, sub, children, action, id }: { title: string; sub?: ReactNode; children: ReactNode; action?: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="mb-8 grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h2 id={id}>{title}</h2>{sub && <p className="mt-0.5 text-[15px] text-muted">{sub}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}
