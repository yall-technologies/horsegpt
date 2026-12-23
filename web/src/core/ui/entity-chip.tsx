"use client";
import { useState } from "react";
import type { EntityChipRole } from "@core/graph/entity-types";


export function EntityChip({
  role, label, claimed, claimToken,
}: {
  role: EntityChipRole; label: string; claimed: boolean; claimToken?: string | null;
}) {
  const [note, setNote] = useState<string | null>(null);
  async function invite() {
    if (!claimToken) return;
    const url = `${window.location.origin}/claim/${claimToken}`;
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
      <span className="text-[15px]">
        <span className="text-muted">{role} </span><span className="font-semibold">{label}</span>
        <span className="sr-only">{claimed ? "Claimed" : "Unclaimed"}</span>
      </span>
      {!claimed && claimToken ? (
        <button type="button" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-teal-ink" onClick={() => void invite()}>
          Invite them
        </button>
      ) : null}
      {note ? <span className="text-[14px] text-muted">{note}</span> : null}
    </span>
  );
}
