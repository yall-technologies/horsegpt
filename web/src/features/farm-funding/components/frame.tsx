import type { ReactNode } from "react";
import { liveText } from "@core/policy/live";
import { AppSwitch } from "@core/ui/app-switch";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { BookSwitcher, inBook, type Book } from "@features/money";

const TABS = [{ key: "home", label: "Applications", href: "/fund" }, { key: "programs", label: "Programs", href: "/fund/programs" }, { key: "losses", label: "Losses", href: "/fund/losses" }, { key: "loans", label: "Loans", href: "/fund/loans" }] as const;
export type Tab = (typeof TABS)[number]["key"];

/** The line every FarmFund screen carries. An admin writes it. */
async function AdviceNote() {
  return <p role="note" className="mt-6 border-t border-line pt-3 text-[14.5px] text-muted">{await liveText("farmfund_advice_note")}</p>;
}
/** The top and bottom of every FarmFund screen. tab: one of the four main ones; back: a page inside one. books: the picker, where a page shows one set of books. */
export function FundFrame({ title, sub, action, back, tab, books, children }: {
  title: string; sub?: ReactNode; action?: ReactNode; back?: { href: string; label: string }; tab?: Tab; books?: { book: Book; books: Book[] }; children: ReactNode;
}) {
  const path = TABS.find((t) => t.key === tab)?.href ?? "/fund";
  return (
    <>
      {back && <p className="no-print"><ButtonLink href={back.href} variant="ghost" size="sm" icon="chevronLeft">{back.label}</ButtonLink></p>}
      <PageHeader title={title} sub={sub} action={action} />
      {tab && <Tabs label="FarmFund" current={tab} items={TABS.map((t) => ({ ...t, href: books ? inBook(t.href, books.book) : t.href }))} />}
      {books && <BookSwitcher books={books.books} current={books.book.key} path={path} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">{children}</div>
      <AdviceNote />
    </>
  );
}
export const FundGate = ({ children }: { children: () => ReactNode | Promise<ReactNode> }) => <AppSwitch on="app_farmfund" name="FarmFund">{children}</AppSwitch>;
export const Failed = ({ what }: { what: string }) => <ErrorState title={what} body="It may be a weak signal. Reload the page to try again." />;
export const LookOnly = () => <p>Only the person who keeps these books can see this.</p>;
