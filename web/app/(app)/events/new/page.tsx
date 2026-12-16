import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ActForm } from "@/components/events-extra/act-form";
import { createEventAction } from "../actions";
import { EventFields } from "./event-fields";

export const metadata: Metadata = { title: "Add an event" };

// Producers add an event as a draft, then add tickets, a map, video and timing files before publishing.
export default function NewEventPage() {
  return (
    <div className="grid max-w-[900px] gap-4">
      <PageHeader title="Add an event" sub="It starts as a draft only you see. Publish it when tickets, map and details are ready." />
      <Card>
        <ActForm action={createEventAction} submit="Make the draft">
          <EventFields />
        </ActForm>
      </Card>
    </div>
  );
}
