import Link from "next/link";
import type { Metadata } from "next";
import { Card, Icon, PageHeader } from "@/components/ui";
import { EntryRequestForm } from "@/components/services/entry-form";

export const metadata: Metadata = { title: "Done-for-you entries" };

export default function EntryServicePage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <div>
        <Link href="/services" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Services</Link>
        <PageHeader title="Done-for-you entries" sub="Busy season? Tell us where you're going and a person on our team handles the entry paperwork with you." />
      </div>
      <Card tone="cream" className="grid gap-2">
        <h2 className="text-[18px]">How it works</h2>
        <ol className="grid list-decimal gap-1 pl-5 text-[15.5px]">
          <li>Send the event, horses, rider and classes below.</li>
          <li>Within 2 business days we write back to confirm the details and anything the event still needs (memberships, papers, health records).</li>
          <li>We do the entry only after you say yes. You pay the event or association yourself: no money goes through HorseGPT.</li>
        </ol>
        <p className="text-[15px] text-muted">We&rsquo;ll tell you up front if there&rsquo;s a fee for the service, before anything is done.</p>
      </Card>
      <EntryRequestForm />
    </div>
  );
}
