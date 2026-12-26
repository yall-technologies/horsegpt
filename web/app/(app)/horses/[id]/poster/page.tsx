import type { Metadata } from "next";
import { AlertPoster } from "@features/my-horses";
import { loadOpenAlerts } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { photoLinks } from "@/lib/data/horse-photos";
import { siteUrl } from "@core/email/send";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Missing horse poster" };

export default async function PosterPage({ params }: { params: Promise<{ id: string }> }) {
  const animalId = decodeURIComponent((await params).id).replace(/^a-/, "");
  const alerts = await loadOpenAlerts();
  const alert = alerts.rows.find((a) => a.animal_id === animalId);
  const back = <BackLink href="/horses/missing">Missing horses</BackLink>;
  if (alerts.state === "error") return <div className="grid gap-4">{back}<p role="alert" className="error-box">The poster didn&rsquo;t load. Reload the page to try again.</p></div>;
  if (!alert) return <div className="grid gap-4">{back}<EmptyState icon="horse" title="This horse isn't posted as missing" body="Post it from the horse's Safety tag and alerts page, then print the poster here." /></div>;
  const url = (await photoLinks([alert.photo])).get(alert.photo ?? "") ?? null;
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-5">
      {back}
      <PageHeader title={`Poster for ${alert.barn_name || alert.name}`} />
      <AlertPoster alert={alert} photoUrl={url} site={await siteUrl()} />
    </div>
  );
}
