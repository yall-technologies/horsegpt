import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Icon, Skeleton, buttonClass, cx } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { adminSet, askToShare, deleteItem } from "@/app/(app)/learn/actions";
import { LearnIcon, type LearnIconName } from "./icons";
import { courseHref, levelLabel, progress, topicLabel, STATUS_WORDS } from "@/lib/learn-core";
import type { CourseRow, PriceTag } from "@/lib/data/learn";
import { PriceChip } from "./pay";

// The Learn section tabs (each has its own address, so Back works).
export function LearnTabs({ current }: { current: "home" | "glossary" | "patterns" | "videos" | "voice" }) {
  const items = [
    { key: "home", label: "Courses", href: "/learn" },
    { key: "glossary", label: "Horse words", href: "/learn/glossary" },
    { key: "patterns", label: "Patterns and tests", href: "/learn/patterns" },
    { key: "videos", label: "Videos", href: "/learn/videos" },
    { key: "voice", label: "Voice notes", href: "/learn/voice" },
  ];
  return (
    <nav aria-label="Learn sections" className="-mx-1 mb-5 mt-1 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 px-1">
        {items.map((t) => (
          <li key={t.key}>
            <Link href={t.href} aria-current={t.key === current ? "page" : undefined}
              className={cx("-mb-px inline-flex min-h-12 items-center border-b-2 px-3.5 font-semibold no-underline",
                t.key === current ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold">
      <Icon name="chevronLeft" size={18} />{label}
    </Link>
  );
}

export function ProgressBar({ done, total, label }: { done: number; total: number; label?: string }) {
  const p = progress(done, total);
  return (
    <div className="grid gap-1.5">
      <div role="progressbar" aria-label={label ?? "Course progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct}
        aria-valuetext={p.label} className="h-2.5 overflow-hidden rounded-full bg-soft">
        <div className="h-full rounded-full bg-teal" style={{ width: `${p.pct}%` }} />
      </div>
      <p className="text-[14.5px] text-muted">{p.label}</p>
    </div>
  );
}

export function CourseCard({ c, price }: { c: CourseRow; price?: PriceTag }) {
  const started = c.done_count > 0 || Boolean(c.last_opened_at);
  return (
    <Link href={courseHref(c.slug)}
      className="grid h-full gap-2 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:border-[#D6CBB4] hover:bg-side hover:text-ink md:p-5">
      <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-muted">
        <LearnIcon name="book" size={18} className="text-teal" />{topicLabel(c.topic)} · {levelLabel(c.level)}
        {c.status !== "published" && <StatusBadge status={c.status} />}
        {price && <PriceChip access={price.access} cents={price.price_cents} />}
      </span>
      <span className="text-[17px] font-bold leading-snug long-text">{c.title}</span>
      {c.summary && <span className="line-clamp-3 text-[15px] text-muted long-text">{c.summary}</span>}
      <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[14px] text-muted">
        <span>{c.lesson_count} lesson{c.lesson_count === 1 ? "" : "s"}</span>
        {c.minutes > 0 && <span>about {c.minutes} min</span>}
        <span>by {c.author_name}</span>
      </span>
      {started && c.lesson_count > 0 && <ProgressBar done={c.done_count} total={c.lesson_count} label={`Progress in ${c.title}`} />}
    </Link>
  );
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "published") return <Badge tone="ok">Shared with everyone</Badge>;
  if (status === "submitted") return <Badge tone="warn">Waiting for a check</Badge>;
  return <Badge tone="neutral">Private draft</Badge>;
}

export function SectionTitle({ icon, children, action }: { icon?: LearnIconName; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex flex-wrap items-center gap-3 first:mt-0">
      <h2 className="flex items-center gap-2">{icon && <LearnIcon name={icon} size={20} className="text-teal" />}{children}</h2>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

// For the author: who can see this item, ask for a check, take the request back, or delete.
export function OwnerBar({ kind, id, status, back, barnName, hidden }:
  { kind: "course" | "pattern" | "video"; id: string; status: string; back: string; barnName?: string | null; hidden?: boolean }) {
  const noun = kind === "course" ? "course" : kind === "pattern" ? "pattern" : "video";
  return (
    <div className="grid gap-3 rounded-[14px] border border-gold-line bg-gold-soft p-4">
      <p className="flex flex-wrap items-center gap-2 font-semibold"><StatusBadge status={status} />
        {hidden ? <span>Hidden by a HorseGPT editor.</span> : <span>Who can see it: {STATUS_WORDS[status] ?? STATUS_WORDS.draft}{barnName && status !== "published" ? ` (shared with ${barnName})` : ""}.</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {status === "draft" && (
          <form action={askToShare}>
            <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
            <button type="submit" className={buttonClass("primary", "sm")}>Ask to share with everyone</button>
          </form>
        )}
        {status === "submitted" && (
          <form action={askToShare}>
            <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
            <input type="hidden" name="withdraw" value="1" />
            <button type="submit" className={buttonClass("secondary", "sm")}>Keep it private instead</button>
          </form>
        )}
        <form action={deleteItem}>
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
          <ConfirmButton label={`Delete ${noun}`} confirmLabel={`Tap again to delete this ${noun}`} className={buttonClass("danger", "sm")} />
        </form>
      </div>
      {status === "draft" && <p className="text-[14.5px] text-muted">A HorseGPT editor checks every {noun} before everyone can see it. If you change it later, it goes back for another check.</p>}
    </div>
  );
}

// For admins: publish, send back, hide or show.
export function AdminBar({ kind, id, status, hidden, back }: { kind: "course" | "pattern" | "video"; id: string; status: string; hidden: boolean; back: string }) {
  const actions: [string, string, "primary" | "secondary" | "danger"][] = [
    ...(status !== "published" ? [["publish", "Publish to everyone", "primary"] as [string, string, "primary"]] : [["unpublish", "Send back to the author", "secondary"] as [string, string, "secondary"]]),
    hidden ? ["show", "Show again", "secondary"] : ["hide", "Hide", "danger"],
  ];
  return (
    <div className="grid gap-2 rounded-[14px] border border-line bg-side p-4">
      <p className="font-semibold">Editor tools</p>
      <div className="flex flex-wrap gap-2">
        {actions.map(([a, label, v]) => (
          <form key={a} action={adminSet}>
            <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
            <input type="hidden" name="action" value={a} /><input type="hidden" name="back" value={back} />
            <button type="submit" className={buttonClass(v, "sm")}>{label}</button>
          </form>
        ))}
      </div>
    </div>
  );
}

export function NotOnYet({ what }: { what: string }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-[16px] border border-line bg-card px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-[12px] border border-line bg-side text-teal"><LearnIcon name="book" size={24} /></span>
      <h2 className="text-[19px]">{what} isn&rsquo;t switched on yet</h2>
      <p className="max-w-prose text-muted">This part of Learn opens soon. Nothing you need is lost.</p>
      <Link href="/chat" className="inline-flex min-h-12 items-center font-semibold">Ask HorseGPT in chat instead</Link>
    </div>
  );
}

export function LearnSkeleton({ label, cards = 4 }: { label: string; cards?: number }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid max-w-[880px] gap-4">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-5 w-72" />
      <Skeleton className="h-12" />
      <div className="grid gap-3 md:grid-cols-2">
        {Array.from({ length: cards }).map((_, i) => <Skeleton key={i} className="h-40" />)}
      </div>
    </div>
  );
}

export function ReadingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid max-w-[720px] gap-4">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-9 w-3/4" />
      <Skeleton className="h-12 w-44" />
      {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className={i % 3 === 2 ? "h-4 w-2/3" : "h-4"} />)}
      <Skeleton className="h-14" />
    </div>
  );
}
