import Link from "next/link";
import type { ReactNode } from "react";
import { Card, EmptyState, Icon, cx, type IconName } from "@/components/ui";
import { money, percent } from "@/lib/community";

// Read-only pieces shared by the community screens.

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold">
      <Icon name="chevronLeft" size={18} />{children}
    </Link>
  );
}

/** Money raised toward a goal: a bar with words, never the bar alone. */
export function ProgressBar({ raised, goal, donors, big }: { raised: number; goal: number; donors: number; big?: boolean }) {
  const pct = percent(raised, goal);
  return (
    <div className="grid gap-1.5">
      <p className={cx("flex flex-wrap items-baseline gap-x-2", big ? "text-[17px]" : "text-[15px]")}>
        <span className={cx("font-bold", big && "text-[22px]")}>{money(raised)}</span>
        <span className="text-muted">raised of {money(goal)}</span>
      </p>
      <div role="progressbar" aria-label="Money raised" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}% of the goal`}
        className={cx("overflow-hidden rounded-full bg-soft", big ? "h-3.5" : "h-2.5")}>
        <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[14.5px] text-muted">{pct}% · {donors} {donors === 1 ? "donor" : "donors"}</p>
    </div>
  );
}

/** "Not switched on yet" for a part of the database that isn't there yet. */
export function NotOnYet({ what, icon = "heart" }: { what: string; icon?: IconName }) {
  return <EmptyState icon={icon} title={`${what} aren't switched on yet`} body="Nothing is lost. This part of HorseGPT opens soon." />;
}

/** Error with a plain reload link (works without JavaScript). */
export function LoadFailed({ what, href }: { what: string; href: string }) {
  return (
    <div role="alert" className="grid gap-2 rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4 md:p-5">
      <p className="flex items-center gap-2 font-semibold"><Icon name="alert" className="text-error" />{what} didn&rsquo;t load.</p>
      <p>It may be a weak signal. <Link href={href}>Try again</Link></p>
    </div>
  );
}

export function Saved({ show, children }: { show: boolean; children: ReactNode }) {
  if (!show) return null;
  return <p role="status" className="mb-4 flex items-center gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3"><Icon name="check" className="text-ok" />{children}</p>;
}

/** Facts list: label / value pairs, skipping empty ones. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15.5px]">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="long-text font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Filter bar as a plain GET form, so filters live in the address and Back works. */
export function FilterBar({ action, children, label }: { action: string; children: ReactNode; label: string }) {
  return (
    <Card tone="cream" className="mb-5">
      <form action={action} role="search" aria-label={label} className="flex flex-wrap items-end gap-3 [&>*]:min-w-[10.5rem] [&>*]:flex-1">
        {children}
        <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-ink bg-card px-4 font-semibold text-ink hover:bg-soft">
          <Icon name="filter" size={18} />Show
        </button>
      </form>
    </Card>
  );
}

export function PhotoBox({ url, alt, className }: { url: string | null | undefined; alt: string; className?: string }) {
  if (!url) {
    return <div aria-hidden="true" className={cx("grid place-items-center bg-side text-muted", className)}><Icon name="horse" size={30} /></div>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={cx("object-cover", className)} />;
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="flex gap-3 rounded-[14px] border border-line bg-side px-4 py-3 text-[15px]"><Icon name="shield" className="mt-0.5 shrink-0 text-teal-dark" /><span>{children}</span></p>;
}

export const STATUS_BADGE = { available: ["ok", "Available"], pending: ["warn", "Adoption pending"], adopted: ["teal", "Adopted"] } as const;
