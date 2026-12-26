import type { Metadata } from "next";
import { ChipForm } from "@features/my-horses";
import { AlertList, loadOpenAlerts } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { photoLinks } from "@/lib/data/horse-photos";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Missing horses" };

export default async function MissingHorses() {
  const alerts = await loadOpenAlerts();
  const photos = await photoLinks(alerts.rows.map((a) => a.photo));
  return (
    <div className="mx-auto grid max-w-[960px] gap-5">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Missing and stolen horses" sub="To post yours, open the horse and choose Safety tag and alerts." />
      <ChipForm />
      {alerts.state === "error" ? <p role="alert" className="error-box">The alerts didn&rsquo;t load. Reload the page to try again.</p>
        : alerts.rows.length === 0 ? <EmptyState icon="horse" title="No horses are missing" body="When a member posts a missing or stolen horse, it shows here." />
        : <AlertList alerts={alerts.rows} photos={photos} />}
    </div>
  );
}
