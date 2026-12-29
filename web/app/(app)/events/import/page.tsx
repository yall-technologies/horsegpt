import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";
import { Card } from "@core/ui/card";
import { Field } from "@/components/care/fields";
import { BusyForm } from "@/components/events/busy-form";

export const metadata: Metadata = { title: "Add an event from a flyer" };

// Event flyer import: a photo or PDF of a flyer, prize list or show bill becomes a draft event the member checks.
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ error?: string; waiting?: string }> }) {
  const { error, waiting } = await searchParams;
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <nav aria-label="Breadcrumb" className="text-[15px]"><Link href="/events" className="font-semibold text-teal-dark underline underline-offset-4">Events</Link></nav>
      <PageHeader title="Add an event from a flyer" sub="Snap the flyer or add the prize list PDF. I read the dates, place, classes and fees into a draft event only you can see. You check it and fix anything I got wrong." />
      {error && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-4 py-3 font-semibold">{error.slice(0, 200)}</p>}
      {waiting && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold">Your flyer is saved. We&apos;ll read it and make the draft event for you, so there&apos;s nothing to type. You&apos;ll get a notice when it&apos;s ready.</p>}
      <Card>
        <BusyForm action="/api/events/flyer" submit="Read the flyer" busyText="Reading the flyer…">
          <Field label="Flyer photo or PDF" htmlFor="flyer" hint="JPG, PNG, WebP or PDF, up to 4 MB. A straight-on photo in good light reads best.">
            <input id="flyer" name="file" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
              className="input min-h-14 py-3 text-[16px] file:mr-3 file:rounded-[10px] file:border-0 file:bg-teal-soft file:px-3 file:py-2 file:font-semibold" />
          </Field>
        </BusyForm>
      </Card>
      <p className="text-[15px] text-muted">Drafts aren&apos;t public. Only approved organizers can publish an event for entries; you can keep a draft to plan around.</p>
    </div>
  );
}
