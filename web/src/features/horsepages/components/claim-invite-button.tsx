"use client";
import { useState } from "react";
import { mintClaimInvite } from "../actions/mint-claim-invite";

export function ClaimInviteButton({ entity }: { entity: string }) {
  const [note, setNote] = useState<string | null>(null);
  async function invite() {
    const token = await mintClaimInvite(entity);
    if (!token) return setNote("This page can't be claimed by link.");
    const url = `${window.location.origin}/claim/${token}`;
    const text = `Know them? Claim this HorseGPT profile: ${url}`;
    if (navigator.share) {
      await navigator.share({ title: "HorseGPT claim", text, url });
      return;
    }
    window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
    setNote("Invite ready to send.");
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="inline-flex min-h-12 items-center font-semibold underline" onClick={() => void invite()}>
        Know them? Text invite link
      </button>
      {note ? <span className="text-[14px] text-muted">{note}</span> : null}
    </span>
  );
}
