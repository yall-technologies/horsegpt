import { cx } from "@core/ui/cx";

/** Sent / not sent line for safety alerts (FormNote says "Saved", which isn't right for an alert). */
export function SentNote({ result }: { result: { ok: boolean; message: string } | null }) {
  return (
    <p role="status" aria-live="assertive" className={cx(!result && "sr-only",
      result && (result.ok ? "rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2" : "rounded-[12px] border border-error-line bg-error-soft px-3 py-2"))}>
      {result ? <><span className="font-semibold">{result.ok ? "Sent. " : "Not sent. "}</span>{result.message}</> : ""}
    </p>
  );
}
