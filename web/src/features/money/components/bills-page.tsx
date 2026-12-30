import { TzCookie } from "@/components/care/tz-cookie";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Icon } from "@core/ui/icons";
import { pickBook } from "../data/books";
import { BillsSent } from "./bills-sent";
import { BillsToPay } from "./bills-to-pay";
import { MoneyFrame } from "./money-frame";

const PROBLEM: Record<string, string> = {
  gone: "That bill isn't on your account.", not_open: "That bill isn't waiting for payment.", off: "Online payment isn't switched on yet. Pay the sender directly.",
  empty: "That bill has nothing to pay.", estimate: "An estimate has nothing to pay.", failed: "Checkout didn't start. Try again in a minute.",
};

export type BillsSearch = { book?: string; paid?: string; canceled?: string; problem?: string };

export async function BillsPage({ searchParams }: { searchParams: Promise<BillsSearch> }) {
  const sp = await searchParams;
  const [{ book, books }, tz, on] = await Promise.all([pickBook(sp.book), getTz(), readLiveFlag("money_bills")]);
  const today = todayIn(tz);
  return (
    <MoneyFrame title="Bills" sub="What you have to pay, and what your barn or vet has billed you." section="bills" path="/money/bills" book={book} books={books}>
      <TzCookie current={tz} />
      {sp.paid && <p role="status" className="mb-4 flex items-start gap-2 rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2"><Icon name="check" className="mt-0.5 text-ok" />Thank you. Your payment went through. The bill shows as paid in a moment; reload if it still says waiting.</p>}
      {sp.canceled && <p role="status" className="mb-4 rounded-[12px] border border-line bg-soft px-3 py-2">Payment cancelled. Nothing was charged.</p>}
      {sp.problem && <p role="alert" className="mb-4 flex items-start gap-2 rounded-[12px] border border-error-line bg-error-soft px-3 py-2"><Icon name="alert" className="mt-0.5 text-error" />{PROBLEM[sp.problem] ?? "That didn't work."}</p>}
      {on ? <BillsToPay book={book} today={today} /> : <p className="mb-8 text-muted">Bills to pay are switched off right now.</p>}
      {/* Invoices are made out to a person, so they show in the member's own books only. */}
      {!book.barnId && !book.shareId && <BillsSent today={today} />}
    </MoneyFrame>
  );
}
