import { BlockButton } from "@features/trust-safety";
import { myMutes } from "@features/trust-safety/server";
import { MuteButton } from "@/components/social/toggle-forms";

// Mute or block a seller. A muted seller's ads leave the marketplace list; a direct link still opens.
export async function SellerSafety({ sellerId, back }: { sellerId: string; back: string }) {
  const muted = (await myMutes())("member", sellerId);
  return (
    <div className="flex flex-wrap items-start gap-2">
      <MuteButton kind="member" id={sellerId} muted={muted} back={back} label={muted ? "Unmute seller" : "Mute seller"} />
      <BlockButton userId={sellerId} back="/market" label="Block seller" />
    </div>
  );
}
