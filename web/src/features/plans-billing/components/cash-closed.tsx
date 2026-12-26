import { EmptyState, ErrorState, PageHeader } from "@core/ui";

export function CashClosed({ off }: { off: boolean }) {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Yalls Cash" />
      {off ? <EmptyState icon="wallet" title="Yalls Cash is turned off right now" body="Nothing is lost. Your requests and earnings are kept." />
        : <ErrorState title="Yalls Cash didn't load" body="Reload the page to try again." />}
    </div>
  );
}
