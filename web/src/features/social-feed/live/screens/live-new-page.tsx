import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { CommunityForm, EpisodeForm, GoLiveForm } from "../live-forms";

export const liveNewMetadata: Metadata = { title: "Go live, add a podcast, start a community" };

export async function LiveNewScreen() {
  const canLive = await socialSwitch("social_live");
  return (
    <div className="mx-auto grid max-w-[680px] gap-8">
      <PageHeader title="Share live" sub="Go live, add a podcast episode, or start a community." />
      <section id="live" className="grid gap-3" aria-label="Go live">
        <h2 className="text-[19px] font-bold">Go live</h2>
        {canLive ? <GoLiveForm /> : <p className="text-muted">Going live is switched off right now.</p>}
      </section>
      <section id="episode" className="grid gap-3" aria-label="Podcast episode">
        <h2 className="text-[19px] font-bold">Podcast episode</h2>
        <EpisodeForm />
      </section>
      <section id="community" className="grid gap-3" aria-label="Community">
        <h2 className="text-[19px] font-bold">Community</h2>
        <CommunityForm />
      </section>
    </div>
  );
}
