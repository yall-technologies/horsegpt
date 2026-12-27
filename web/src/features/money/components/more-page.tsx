import "server-only";
import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { pickBook } from "../data/books";
import { inBook, type Book } from "../domain/book";
import { MoneyFrame } from "./money-frame";

type Item = { href: string; label: string; line: string; show?: boolean };

export async function MorePage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, viewers, crew, policies] = await Promise.all([pickBook(sp.book), readLiveFlag("money_viewers"), readLiveFlag("money_crew"), readLiveFlag("money_policies")]);
  const groups = moreGroups(book, { viewers, crew, policies });
  return (
    <MoneyFrame title="More" section="more" path="/money/more" book={book} books={books}>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {groups.map(([title, items]) => (
          <section key={title} aria-label={title}>
            <h2 className="mb-2 text-[19px]">{title}</h2>
            <ul className="grid gap-2">
              {items.filter((i) => i.show !== false).map((i) => (
                <li key={i.href}>
                  <Link href={inBook(i.href, book)} className="block min-h-12 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-soft hover:text-ink">
                    <span className="block font-semibold">{i.label}</span>
                    <span className="block text-[14.5px] text-muted">{i.line}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </MoneyFrame>
  );
}

function moreGroups(book: Book, on: { viewers: boolean; crew: boolean; policies: boolean }): [string, Item[]][] {
  const write = book.canChange;
  return [
    ["Keep the books tidy", [
      { href: "/money/categories", label: "Categories", line: "Name your own and set their tax lines.", show: write },
      { href: "/money/found", label: "Found costs", line: "Add what you already paid for elsewhere in the app.", show: write && !book.barnId },
      { href: "/money/files", label: "Files", line: "Bring lines in from a file, or save them to one." },
      { href: "/money/mileage", label: "Mileage", line: "Log the miles you haul." },
    ]],
    ["At tax and loan time", [
      { href: "/money/share", label: "Who can look", line: "Let an accountant or a lender see the books.", show: on.viewers },
      { href: "/money/close", label: "Close a month", line: "Lock amounts you have already reported.", show: write },
      { href: "/money/worth", label: "Own and owe", line: "List what you have and what you still owe.", show: write },
    ]],
    ["People and cover", [
      { href: "/money/crew", label: "Crew", line: "Log hours and write down what you paid.", show: write && on.crew },
      { href: "/money/insurance", label: "Insurance", line: "Keep your policies and claims.", show: write && on.policies },
      { href: "/barn/billing", label: "Barn billing", line: "Bill the people who board with the barn.", show: write && book.barnId !== null },
    ]],
  ].filter((g): g is [string, Item[]] => (g[1] as Item[]).some((i) => i.show !== false));
}
