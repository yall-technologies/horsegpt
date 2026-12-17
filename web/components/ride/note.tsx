import { cx } from "@/components/ui/cx";

/** Sent / not sent line for safety alerts (FormNote says "Saved", which isn't right for an alert). */
export function SentNote({ result }: { result: { ok: boolean; message: string } | null }) {
  return (
    <p role="status" aria-live="assertive" className={cx(!result && "sr-only",
      result && (result.ok ? "rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2" : "rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2"))}>
      {result ? <><span className="font-semibold">{result.ok ? "Sent. " : "Not sent. "}</span>{result.message}</> : ""}
    </p>
  );
}
