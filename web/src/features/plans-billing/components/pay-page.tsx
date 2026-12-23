import "server-only";
import { PageHeader } from "@core/ui";
import { PayIntentForm } from "./pay-intent-form";

export function PayPage() {
  return (
    <div className="mx-auto grid w-full max-w-[460px] gap-4">
      <PageHeader title="Yalls Pay" sub="Plans, entries and barn bills." />
      <section aria-label="Pay" className="rounded-[24px] bg-card p-5"><PayIntentForm /></section>
    </div>
  );
}
