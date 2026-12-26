import type { ReactNode } from "react";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { inBook, type Book } from "../domain/book";
import { SECTIONS, type SectionKey } from "../config/sections";
import { BookSwitcher } from "./book-switcher";

/** Every Money page's top: title, whose books, and the app's own menu. path is this page's address without ?book=. */
export function MoneyFrame({ title, sub, action, section, path, book, books, children }: {
  title: string; sub?: ReactNode; action?: ReactNode; section: SectionKey; path: string; book: Book; books: Book[]; children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} sub={sub} action={action} />
      <BookSwitcher books={books} current={book.key} path={path} />
      <Tabs label="Money" current={section} items={SECTIONS.filter((s) => book.canChange || !s.own).map((s) => ({ key: s.key, label: s.label, href: inBook(s.href, book) }))} />
      {!book.canChange && <p role="note" className="mb-4 rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3">You can look at these books. Only {book.name} can change them.</p>}
      {children}
    </>
  );
}
