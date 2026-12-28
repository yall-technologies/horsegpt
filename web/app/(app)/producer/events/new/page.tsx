import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";
import { Card } from "@core/ui/card";
import { OfficeForm } from "@/components/producer/office-form";
import { EventFields } from "@/components/producer/event-fields";
import { myProducerApp, ruleChoices } from "@/lib/data/producer";
import { createEventAction } from "../../office-actions";

export const metadata: Metadata = { title: "Create an event" };

export default async function NewEventPage() {
  const [{ isProducer }, { covers, grounds }] = await Promise.all([myProducerApp(), ruleChoices()]);
  return (
    <div className="mx-auto grid max-w-[820px] gap-5">
      <p><Link href="/producer" className="underline">Back to Producer</Link></p>
      <PageHeader title="Create an event" sub="It starts as a draft only you and your staff see. Add classes and prices next, then publish." />
      {!isProducer && (
        <Card tone="cream">
          <p className="text-[15.5px]">You can build the whole event now. Publishing it needs an approved producer application; <Link href="/producer#apply" className="underline">apply on the Producer page</Link>.</p>
        </Card>
      )}
      <Card>
        <OfficeForm action={createEventAction} submit="Create event" reset={false} label="Create an event">
          <EventFields covers={covers} grounds={grounds} />
        </OfficeForm>
      </Card>
    </div>
  );
}
