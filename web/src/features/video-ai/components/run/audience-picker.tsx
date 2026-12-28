"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { FormNote } from "@/components/care/fields";
import { setAudienceAction } from "../../actions/set-audience";
import { AUDIENCE_WORDS, type Audience } from "../../domain/run-types";
import { AudienceField } from "../audience-field";

type Props = { logId: string; value: Audience; canShare: boolean; hasHorse: boolean; held: boolean; everyoneOn: boolean };

/** Who sees this run. Set by the rider or a linked parent. */
export function AudiencePicker({ logId, value, canShare, hasHorse, held, everyoneOn }: Props) {
  const id = useId();
  const router = useRouter();
  const [pick, setPick] = useState(value);
  const [busy, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);
  function save(e: React.FormEvent) {
    e.preventDefault();
    setNote(null);
    start(async () => {
      const r = await setAudienceAction(logId, pick);
      setNote(r.ok ? { ok: true, message: `This run is now set to ${AUDIENCE_WORDS[r.value].name}.` } : { ok: false, message: r.error });
      if (r.ok) router.refresh();
    });
  }
  return (
    <form onSubmit={save} className="grid gap-2">
      <AudienceField id={id} value={pick} onChange={setPick} canShare={canShare} hasHorse={hasHorse} />
      {held && <p className="font-semibold">A parent chose this.</p>}
      {!everyoneOn && pick === "everyone" && <p className="text-[14px] text-muted">Showing runs to every member is switched off right now.</p>}
      <div><Button type="submit" variant="primary" disabled={busy || pick === value}>{busy ? "Saving…" : "Save who sees it"}</Button></div>
      <FormNote result={note} />
    </form>
  );
}
