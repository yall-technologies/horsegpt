import "server-only";
import { longDate } from "@/lib/care-dates";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { endView } from "../actions/end-view";
import { pickBook } from "../data/books";
import { bookViewers } from "../data/viewers";
import { inBook } from "../domain/book";
import { VIEWER_ROLES } from "../domain/viewer-roles";
import { ActButton } from "./act-button";
import { MoneyFrame } from "./money-frame";
import { AcceptBooks, CodeForm } from "./share-forms";

export async function SharePage({ searchParams }: { searchParams: Promise<{ book?: string; code?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, on] = await Promise.all([pickBook(sp.book), readLiveFlag("money_viewers")]);
  const viewers = book.canChange ? await bookViewers(book) : null;
  const shared = books.filter((b) => b.shareId);
  return (
    <MoneyFrame title="Who can look" sub="Let an accountant or a lender see your books. They can't change anything." section="more" path="/money/share" book={book} books={books}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {!on && <p role="note">Sharing the books is switched off. Nobody new can look.</p>}
        {sp.code && on && (
          <Card>
            <h2 className="mb-2 text-[19px]">Someone shared their books with you</h2>
            <p className="mb-3">You will be able to look at their money in, money out and reports. You can&apos;t change anything.</p>
            <AcceptBooks code={sp.code} />
          </Card>
        )}
        {on && book.canChange && (
          <Card>
            <h2 className="mb-1 text-[19px]">Let someone look</h2>
            <p className="mb-3 text-muted">{book.name}</p>
            <CodeForm key={book.key} book={book.key} />
          </Card>
        )}
        {viewers && (
          <Card>
            <h2 className="mb-2 text-[19px]">People who can look</h2>
            {viewers.state !== "ok" ? <ErrorState title="The list didn't load." body="Reload the page to try again." />
              : viewers.rows.length === 0 ? <p className="text-muted">Nobody else can look at these books.</p> : (
                <ul className="grid gap-3">
                  {viewers.rows.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                      <span className="long-text min-w-0">
                        <span className="block font-semibold">{v.label}</span>
                        <span className="block text-[14.5px] text-muted">{VIEWER_ROLES[v.role]}</span>
                        <span className="block text-[14.5px] text-muted">{v.accepted ? "Can look now" : v.codeEndsOn ? <>Link not used yet. It works until {longDate(v.codeEndsOn)}</> : "Link not used yet"}</span>
                      </span>
                      <ActButton action={endView} fields={{ id: v.id }} label="Stop sharing" sure="Tap again to stop" about={v.label} />
                    </li>
                  ))}
                </ul>
              )}
          </Card>
        )}
        <Card>
          <h2 className="mb-2 text-[19px]">Books shared with me</h2>
          {shared.length === 0 ? <p className="text-muted">Nobody has shared their books with you.</p> : (
            <ul className="grid gap-3">
              {shared.map((b) => (
                <li key={b.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <span className="long-text min-w-0 font-semibold">{b.name}</span>
                  <span className="flex flex-wrap gap-2">
                    <ButtonLink size="sm" href={inBook("/money", b)}>Look</ButtonLink>
                    <ActButton action={endView} fields={{ id: b.shareId ?? "" }} label="Stop looking" sure="Tap again to stop" about={b.name} next="/money/share" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </MoneyFrame>
  );
}
