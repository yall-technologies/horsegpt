"use client";
import { PrintStyles } from "@/components/tools/print-styles";
import { Button } from "@core/ui";

const line = "input min-h-12 print:border-0 print:border-b print:rounded-none print:px-0";
const Blank = ({ id, label, value, type = "text" }: { id: string; label: string; value?: string; type?: string }) => (
  <div className="field"><label htmlFor={id}>{label}</label><input id={id} type={type} defaultValue={value} autoComplete="off" className={line} /></div>
);
const Sign = ({ who }: { who: string }) => (
  <div className="grid gap-1 pt-8"><span className="border-b border-ink" /><span className="flex justify-between text-[15px]"><span>{who} signature</span><span>Date</span></span></div>
);

/** A bill of sale to check, print and sign. What's typed here stays on this page and isn't saved. */
export function BillOfSale({ facts, sellers, today }: { facts: [string, string][]; sellers: string; today: string }) {
  return (
    <div className="grid gap-5">
      <PrintStyles />
      <div data-print className="grid gap-5 rounded-[16px] border border-line bg-white p-5 text-ink" data-testid="bill-of-sale">
        <h2>Bill of sale for a horse</h2>
        <dl className="grid gap-x-6 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-1.5"><dt>{k}</dt><dd className="text-right font-semibold long-text">{v}</dd></div>)}</dl>
        <div className="grid gap-4 sm:grid-cols-2">
          <Blank id="bill-seller" label="Seller, full legal name" value={sellers} /><Blank id="bill-buyer" label="Buyer, full legal name" />
          <Blank id="bill-seller-address" label="Seller address" /><Blank id="bill-buyer-address" label="Buyer address" />
          <Blank id="bill-price" label="Price" /><Blank id="bill-date" label="Date of sale" type="date" value={today} />
        </div>
        <div className="field"><label htmlFor="bill-terms">Terms, health problems the seller knows about, and what comes with the horse</label><textarea id="bill-terms" rows={4} className="input" /></div>
        <p>The seller says they own this horse, may sell it, and that nobody else has a claim on it except as written above. The seller hands ownership to the buyer on the date of sale, once the price is paid.</p>
        <div className="grid gap-6 sm:grid-cols-2"><Sign who="Seller" /><Sign who="Buyer" /></div>
      </div>
      <div><Button variant="primary" icon="file" onClick={() => window.print()}>Print it</Button></div>
    </div>
  );
}
