import { EmptyState } from "@core/ui/empty-state";
import { ButtonLink } from "@core/ui/button";

/** For someone on a side of the breeding who can't open its full timeline. */
export function PartyLinks({ id }: { id: string }) {
  return (
    <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="file" title="The papers for this breeding"
      body="The full timeline belongs to the person who keeps it. You can read and sign what needs you here.">
      <ButtonLink href={`/breeding/${id}/contract`} variant="primary">Contract</ButtonLink>
      <ButtonLink href={`/breeding/${id}/papers`}>Foal papers</ButtonLink>
    </EmptyState>
  );
}
