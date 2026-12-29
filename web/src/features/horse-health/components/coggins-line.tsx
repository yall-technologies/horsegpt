import { longDate } from "@/lib/care-dates";
import { unclearWords, type CogginsStatus } from "@/lib/vaccines";
import { Badge } from "@core/ui/badge";

const TONE = { positive: "danger", waiting: "warn", expired: "danger", unclear: "warn", soon: "warn", ok: "ok" } as const;
// Numbers stand apart from the words, so the words can be shown in Spanish.
const wordOf = (s: CogginsStatus) => (s.state === "positive" ? "Positive" : s.state === "waiting" ? "At the lab" : s.state === "unclear" ? "No negative result" : s.state === "expired" ? <>Expired {-s.days} {s.days === -1 ? "day ago" : "days ago"}</> : <>{s.days} {s.days === 1 ? "day left" : "days left"}</>);

/** The newest Coggins: when it was done, how long it counts, and a plain warning when it came back positive. */
export function CogginsLine({ coggins }: { coggins: { testedOn: string; result: string | undefined; status: CogginsStatus } | null }) {
  if (!coggins) return <p className="text-muted">No Coggins test on file.</p>;
  const { testedOn, result, status } = coggins, positive = status.state === "positive", unclear = status.state === "unclear", counts = !positive && !unclear && status.state !== "waiting";
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 text-[16px]">Tested {longDate(testedOn)}{counts && <>{", good until"} {longDate(status.expiresOn)}</>} <Badge tone={TONE[status.state]}>{wordOf(status)}</Badge></p>
      {unclear && <p>{unclearWords(result)}</p>}
      {positive && <p role="alert" className="rounded-[10px] border border-error-line bg-error-soft p-3 font-semibold">This horse can&apos;t travel or show on this test. Keep it apart from other horses, and call your vet and your state&apos;s animal health office.</p>}
    </>
  );
}
