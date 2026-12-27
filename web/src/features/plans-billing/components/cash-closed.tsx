import { EmptyState, ErrorState, PageHeader } from "@core/ui";

export function CashClosed({ off }: { off: boolean }) {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Cash" />
      {off ? <EmptyState icon="wallet" title="Cash is turned off right now" body="Nothing is lost. Your requests and earnings are kept." />
        : <ErrorState title="Cash didn't load" body="Reload the page to try again." />}
    </div>
  );
}
