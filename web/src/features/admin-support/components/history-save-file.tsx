import { readAuditReasonMin } from "@core/policy/audit-reason";
import { Button, Card } from "@core/ui";

export async function HistorySaveFile() {
  const min = await readAuditReasonMin();
  return (
    <Card tone="cream">
      <h2 className="text-[19px]">Save as a file</h2>
      <p className="mb-3 text-[15px] text-muted">Only the Owner can do this. It is written into the history with your reason.</p>
      <form action="/api/admin/history" method="get" className="grid gap-3 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="file-from">From day</label>
          <input id="file-from" name="from" type="date" required className="input min-h-12" />
        </div>
        <div className="field">
          <label htmlFor="file-to">To day</label>
          <input id="file-to" name="to" type="date" required className="input min-h-12" />
        </div>
        <div className="field sm:col-span-2">
          <label htmlFor="file-reason">Reason (saved in the history)</label>
          <textarea id="file-reason" name="reason" required minLength={min} maxLength={500} rows={2} className="input" />
        </div>
        <Button type="submit" className="justify-self-start">Save as a file</Button>
      </form>
    </Card>
  );
}
