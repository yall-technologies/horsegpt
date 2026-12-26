import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";

export function SwitchedOff({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon="lock" title="This is switched off right now" body="Nothing you saved is lost. Check back later." action={{ label: "Back to Ride", href: "/ride" }} />
    </>
  );
}
