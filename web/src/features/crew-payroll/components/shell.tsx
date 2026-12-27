import type { ReactNode } from "react";
import { liveText } from "@core/policy/live";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { inBook, type Book } from "@features/money";
import { BookSwitcher } from "@features/money/server";

const TABS = [
  { key: "crew", href: "/crew", label: "Crew" }, { key: "hiring", href: "/crew/hiring", label: "Hiring" }, { key: "hours", href: "/crew/hours", label: "Time cards" }, { key: "pay", href: "/crew/pay-run", label: "Pay runs" },
  { key: "papers", href: "/crew/papers", label: "Papers" }, { key: "housing", href: "/crew/housing", label: "Housing" }, { key: "mine", href: "/crew/mine", label: "My own work" },
] as const;
export type Tab = (typeof TABS)[number]["key"];
export type Place = { book: Book; books: Book[] };
export type AskedBook = { searchParams: Promise<{ book?: string }> };

/** The top and bottom of every CrewPay screen: title, whose crew, the menu, and the line that says this isn't advice. */
export async function Shell({ title, sub, tab, path, place, action, children }: { title: string; sub?: ReactNode; tab: Tab; path: string; place?: Place; action?: ReactNode; children: ReactNode }) {
  const note = await liveText("crewpay_note");
  return (
    <div className="mx-auto grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-5">
      <div className="min-w-0">
        <PageHeader title={title} sub={sub} action={action} />
        {place && <BookSwitcher books={place.books} current={place.book.key} path={path} />}
        <Tabs label="CrewPay" current={tab} items={TABS.map((t) => ({ key: t.key, label: t.label, href: place ? inBook(t.href, place.book) : t.href }))} />
      </div>
      {children}
      {note && <p className="max-w-prose text-[14.5px] text-muted">{note}</p>}
    </div>
  );
}
export const PartFailed = () => <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>;
/** Shown to somebody who may look at these books but not run the pay. */
export const NoPay = () => <p>Only the people who handle this place&apos;s money can see crew pay. Ask the owner if you need it.</p>;
export const CrewSwitch = ({ children }: { children: () => ReactNode | Promise<ReactNode> }) => <AppSwitch on="app_crewpay" name="CrewPay">{children}</AppSwitch>;
