import { EmptyState } from "@core/ui/empty-state";
import { NOT_READ, SENT_BACK_TITLE } from "../../domain/paper-filing";
import type { FileAs } from "../../domain/uploads-data-shared";

/** A Coggins or a flyer that waited in line and couldn't be filed: why, and where to add a better one. */
export function SentBackNote({ as, why, horseId }: { as: FileAs; why?: string | null; horseId: string | null }) {
  const action = as === "coggins" ? { label: "Scan it again", href: `/health/coggins${horseId ? `?horse=${horseId}` : ""}` } : { label: "Add the flyer again", href: "/events/import" };
  return <EmptyState className="mt-4" icon="doc" title={SENT_BACK_TITLE[as]} body={why || NOT_READ} action={action} />;
}
