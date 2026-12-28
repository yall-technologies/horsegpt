import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import type { DeskPage } from "./pages";
import { ShowTab } from "./show-tab";

type Tab = { key: string; label: string; href: string };
type Props = { title: string; sub?: ReactNode; back?: { href: string; label: string }; action?: ReactNode; wide?: boolean; children: ReactNode; tabs?: { label: string; current: string; items: Tab[] }; which?: { page: DeskPage; pages: DeskPage[]; path: string } };

/** The shell of every office screen: a way back, a title, which page it's for, and the office's own tabs. */
export function DeskFrame({ title, sub, back, action, wide, children, tabs, which }: Props) {
  return (
    <div className={cx("mx-auto grid grid-cols-[minmax(0,1fr)] gap-4", wide ? "max-w-[960px]" : "max-w-[720px]")}>
      {back && <Link href={back.href} className="inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />{back.label}</Link>}
      <PageHeader title={title} sub={sub} action={action} />
      {which && which.pages.length > 1 && (
        <details className="rounded-[14px] border border-line bg-side px-4">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold long-text">For {which.page.name}. Change page</summary>
          <ul className="grid gap-1 pb-3">{which.pages.map((p) => <li key={p.id}><Link href={`${which.path}?page=${p.id}`} aria-current={p.id === which.page.id ? "true" : undefined} className="inline-flex min-h-12 items-center long-text">{p.name}</Link></li>)}</ul>
        </details>
      )}
      {tabs && <Tabs label={tabs.label} current={tabs.current} items={tabs.items} />}
      {tabs && <ShowTab label={tabs.label} current={tabs.current} />}
      {children}
    </div>
  );
}

/** Shown when a member opens an office but runs no page yet. */
export const NoPageYet = ({ what }: { what: string }) => (
  <EmptyState icon="profiles" title="Make your page first" body={`${what} works for a farm, business or trainer page. It takes a minute to make one.`} action={{ label: "Make a page", href: "/profiles/new" }} />
);
