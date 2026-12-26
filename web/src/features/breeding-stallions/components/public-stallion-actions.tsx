import { FollowHorseButton } from "@features/my-horses";
import { ShareOut } from "@/components/social/share-out";
import { stallionHref } from "@/lib/incentives";
import { ButtonLink } from "@core/ui/button";
import { requestState } from "../domain/directory-query";
import type { FoundStallion } from "../services/find-stallions";
import type { StallionExtras } from "../services/load-stallion-page";

export function PublicStallionActions({ m, extras }: { m: FoundStallion; extras: StallionExtras }) {
  const state = requestState(m.accepting, extras.seasons);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {state !== "closed" && (
          <ButtonLink href={`/breeding/new?stallion=${encodeURIComponent(m.animal_id)}`} variant="primary" icon="heart" className="w-full sm:w-auto">
            {state === "full" ? "Join the waiting list" : "Request a breeding"}
          </ButtonLink>
        )}
        {extras.follow && <FollowHorseButton animalId={m.animal_id} name={m.name} following={extras.follow.following} />}
        <ShareOut path={`${stallionHref(m.name)}?id=${m.animal_id}`} what={m.name} note="Only the link is shared. People see this page if they're on HorseGPT." />
        <ButtonLink href={`/chat?q=${encodeURIComponent(`Tell me about the stallion ${m.name}`)}`} variant="secondary" icon="chat">Ask HorseGPT about him</ButtonLink>
        <ButtonLink href={`/horses/a-${m.animal_id}/pedigree`} variant="secondary" icon="horse">His full pedigree</ButtonLink>
      </div>
      {state === "closed" && <p className="font-semibold">He isn&apos;t taking bookings right now.</p>}
      {state === "full" && <p className="text-[15px]">His season is full. You can still ask to be next in line.</p>}
      {state === "open" && extras.instant && <p className="text-[15px]">A request is accepted right away while he has places.</p>}
      {extras.keeper && <p><ButtonLink href={`/breeding/stallion/${m.animal_id}`} variant="secondary" icon="pencil">Is this your stallion? Manage his page</ButtonLink></p>}
    </div>
  );
}
