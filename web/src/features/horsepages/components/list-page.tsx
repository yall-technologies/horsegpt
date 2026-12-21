import { PageHeader } from "@core/ui";

export function ListPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="List a HorsePage" sub="Business and ranch pages are public by default. You can hide yours later." />
      <p>Open your claimed barn page to publish it on HorsePages.</p>
    </div>
  );
}
