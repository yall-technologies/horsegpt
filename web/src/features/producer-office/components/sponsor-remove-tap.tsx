import { OfficeForm, type OfficeResult } from "@/components/producer/office-form";
import { summaryClass } from "./section";

/** Remove with a second tap, naming the row for screen readers. */
export function RemoveTap({ action, hidden, what }: { action: (p: OfficeResult, f: FormData) => Promise<OfficeResult>; hidden: Record<string, string>; what: string }) {
  return (
    <details>
      <summary className={summaryClass}>Remove<span className="sr-only">: {what}</span></summary>
      <OfficeForm action={action} hidden={hidden} variant="danger" size="sm" reset={false} label={`Remove ${what}`} submit={<>Yes, remove<span className="sr-only">: {what}</span></>} />
    </details>
  );
}
