import { EmptyState } from "@core/ui/empty-state";
import { NOT_READ, SENT_BACK_TITLE } from "../../domain/paper-filing";
import type { FileAs } from "../../domain/uploads-data-shared";
import { TryOnceMore } from "./try-once-more";

/** A Coggins or a flyer that waited in line and couldn't be filed: why, where to add a better one, and one more try when every try is used up. */
export function SentBackNote({ as, why, horseId, againId }: { as: FileAs; why?: string | null; horseId: string | null; againId: string | null }) {
  const action = as === "coggins" ? { label: "Take a new photo", href: `/health/coggins${horseId ? `?horse=${horseId}` : ""}` } : { label: "Add a new photo", href: "/events/import" };
  return (
    <EmptyState className="mt-4" icon="doc" title={SENT_BACK_TITLE[as]} body={why || NOT_READ} action={action}>
      {againId && <TryOnceMore uploadId={againId} />}
    </EmptyState>
  );
}
