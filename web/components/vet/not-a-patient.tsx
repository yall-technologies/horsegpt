import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";

/** A horse nobody shared with this member. The words are the same for a horse that doesn't exist, so the page gives nothing away. */
export const NotAPatient = () => (
  <>
    <PageHeader title="Vet practice" />
    <EmptyState icon="shield" title="This horse isn't on your patient list" body="Horses show here once their owner shares them with you. Ask the owner to share the horse from its page." action={{ label: "See my patients", href: "/vet" }} />
  </>
);
