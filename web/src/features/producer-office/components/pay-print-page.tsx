import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventForOffice } from "@/lib/data/producer";
import { safeTz } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { ErrorState } from "@core/ui/error-state";
import { PrintButton } from "@/components/producer/print-button";
import { payoutChecks, payoutsDue } from "../data/pay-read";
import { amountInWords } from "../domain/amount-words";
import { wonFor } from "../domain/pay-lines";

export const printChecksMetadata: Metadata = { title: "Checks" };
const CENTS = 100;
const MEMO_LINES = 3;
const exact = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD" });
const dayIn = (iso: string, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "long", day: "numeric", year: "numeric" }).format(new Date(iso));

/** Checks written down and not yet cashed, three to a letter page, for blank check stock. */
export async function PrintChecksPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ check?: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const [{ eventId }, { check }] = await Promise.all([params, searchParams]);
  const a = await eventForOffice(eventId);
  if (a === "error") return <ErrorState title="Checks can't be read right now" body="Try again in a minute." />;
  if (!a?.canRun) notFound();
  const [checks, due, fallbackTz] = await Promise.all([payoutChecks(eventId), payoutsDue(eventId), getTz()]);
  const tz = safeTz(a.event.timezone ?? fallbackTz);
  const list = checks.rows.filter((c) => c.method === "check" && c.status === "paid" && (!check || c.id === check));
  const memo = (key: string) => {
    const won = (due.rows.find((d) => d.payee_key === key)?.lines ?? []).map(wonFor);
    return [a.event.name, ...won.slice(0, MEMO_LINES), ...(won.length > MEMO_LINES ? ["and more"] : [])].join(" · ");
  };
  return (
    <main id="main" className="mx-auto grid max-w-[900px] gap-4 bg-white p-4 text-ink print:block print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={`/producer/events/${eventId}?tab=money`} className="underline">Back to the event</Link>
        {list.length > 0 && <PrintButton />}
      </div>
      <h1 className="print:hidden">Checks to print</h1>
      {checks.failed || due.failed ? <ErrorState title="Checks can't be read right now" body="Try again in a minute." />
        : !list.length ? <p>No checks to print. On the Money tab, hand over money by check first. Then print it here.</p> : (
          <>
            <p className="print:hidden">Use blank check stock. Set the printer to letter paper at full size. Each check needs a signature from the office.</p>
            {list.map((c) => (
              <section key={c.id} aria-label={`Check for ${c.payee_name}`} className="grid h-[3.3in] break-inside-avoid content-between gap-2 overflow-hidden border-b border-dashed border-ink py-4 print:px-6 print:[&:nth-of-type(3n)]:break-after-page">
                <div className="flex justify-between gap-4"><p className="font-semibold">{a.event.name}</p><p className="text-right">{c.check_no && <>Check <span className="num">{c.check_no}</span><br /></>}{dayIn(c.paid_at, tz)}</p></div>
                <div className="flex items-end justify-between gap-4"><p className="min-w-0 flex-1 border-b border-ink">Pay to <strong>{c.payee_name}</strong></p><p className="num border border-ink px-3 py-1 font-bold">{exact(Number(c.amount_cents))}</p></div>
                <p className="border-b border-ink">{amountInWords(Number(c.amount_cents))} dollars</p>
                <div className="flex items-end justify-between gap-6"><p className="min-w-0 flex-1 text-[14px]">Memo: {memo(c.payee_key)}</p><p className="w-[2.6in] border-t border-ink pt-1 text-[13px]">Office signature needed</p></div>
              </section>
            ))}
          </>
        )}
    </main>
  );
}
