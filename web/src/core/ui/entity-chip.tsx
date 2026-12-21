"use client";
import { useState } from "react";
import { cx } from "@core/ui/cx";
import type { EntityChipRole } from "@core/graph/entity-types";

const CLAIMED = "bg-white border-[#0B6E66] text-[#0B6E66]";
const UNCLAIMED = "bg-[#F4EDE3] border-dashed border-[#C4B5A0] text-[#6B5E52]";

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
      <span className={cx("inline-flex min-h-12 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold", claimed ? CLAIMED : UNCLAIMED)}>
        {role}: {label} · {claimed ? "Claimed" : "Unclaimed"}
      </span>
      {!claimed && claimToken ? (
        <button type="button" className="inline-flex min-h-12 items-center font-semibold underline" onClick={() => void invite()}>
          Know them? Text invite link
        </button>
      ) : null}
      {note ? <span className="text-[14px] text-muted">{note}</span> : null}
    </span>
  );
}
