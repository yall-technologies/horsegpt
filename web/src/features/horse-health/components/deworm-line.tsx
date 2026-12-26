import { longDate } from "@/lib/care-dates";
import { SHEDDER_WORDS } from "@/lib/parasite";
import type { HorseShots } from "@/lib/shots-view";
import { Badge } from "@core/ui/badge";

const TONE = { high: "danger", moderate: "warn", low: "ok" } as const;

/** The last egg count and deworming, what they say about this horse, and when the next ones are. */
export function DewormLine({ shots: s }: { shots: HorseShots }) {
  const { shedder, nextDewormOn, nextFecOn, words } = s.plan;
  return (
    <>
      <p className="text-[16px] long-text empty:hidden">
        {s.fec ? <>Last egg count {longDate(s.fec.on)}: <span className="font-semibold">{s.fec.epg != null ? `${s.fec.epg} eggs per gram` : "no number saved"}</span>{shedder && <> <Badge tone={TONE[shedder]}>{SHEDDER_WORDS[shedder]}</Badge></>}</> : s.plan.youngHorse ? "No fecal egg count on file." : null}
        {s.lastDewormOn && <> Last dewormed {longDate(s.lastDewormOn)}.</>}
      </p>
      <p className="text-[16px] long-text">{words}</p>
      {(nextDewormOn || nextFecOn) && (
        <p className="text-[16px]">{nextDewormOn && <>Next deworming about <span className="font-semibold">{longDate(nextDewormOn)}</span>. </>}{nextFecOn && <>Next egg count about <span className="font-semibold">{longDate(nextFecOn)}</span>.</>}</p>
      )}
    </>
  );
}
