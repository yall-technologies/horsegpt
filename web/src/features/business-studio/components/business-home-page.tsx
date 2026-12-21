import { ButtonLink, PageHeader } from "@core/ui";

export function BusinessHomePage() {
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="HorseGPT for your business" sub="Open Owner Studio for CRM, codes, promo kits and the scheduler." />
      <ButtonLink href="/business/studio" variant="primary">Open Owner Studio</ButtonLink>
      <ButtonLink href="/crm">Follow to CRM</ButtonLink>
      <ButtonLink href="/sites">Ranch sites</ButtonLink>
    </div>
  );
}
