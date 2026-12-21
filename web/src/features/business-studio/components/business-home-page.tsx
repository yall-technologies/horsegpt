import { ButtonLink, PageHeader, EntityShell } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function BusinessHomePage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id, name").eq("owner_id", me?.userId ?? "").limit(1);
  const page = ((data ?? []) as { id: string; name: string }[])[0];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="HorseGPT for your business" sub="Open Owner Studio for CRM, codes, promo kits and the scheduler." />
      {page ? <EntityShell entityType="organization" entityUuid={page.id} title={page.name} role="Producer" claimed /> : null}
      <ButtonLink href="/business/studio" variant="primary">Open Owner Studio</ButtonLink>
      <ButtonLink href="/crm">Follow to CRM</ButtonLink>
      <ButtonLink href="/sites">Ranch sites</ButtonLink>
    </div>
  );
}
