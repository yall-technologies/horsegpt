import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAsks } from "../server/read-studio";
import { saveAskAction } from "../services/save-ask-action";
import { triageAskAction } from "../services/triage-ask-action";
import { StudioReasonForm } from "./studio-reason-form";

export const asksMetadata: Metadata = { title: "Asks" };

export async function AsksPage() {
  await requireStudioAdmin();
  const asks = await listAsks();
  const open = asks.rows.filter((a) => a.status !== "declined");
  return (
    <>
      <PageHeader title="Asks" sub="Every ask saved word for word, with a UUID and an ASK id." />
      <StudioReasonForm action={saveAskAction} hidden={{}} submit="Save ask">
        <div className="field">
          <label htmlFor="raw">Ask, in the owner&rsquo;s words</label>
          <textarea id="raw" name="raw" className="input" rows={4} required maxLength={20000} />
        </div>
      </StudioReasonForm>
      {asks.state === "error" ? <ErrorState title="Asks didn&rsquo;t load" body="Reload the page to try again." />
        : asks.state === "missing" ? <EmptyState icon="clock" title="Asks aren&rsquo;t switched on yet" body="The starter tables land with the held change file." />
        : asks.rows.length === 0 ? <EmptyState icon="clock" title="No asks yet" body="Save the first ask above." />
        : (
          <ul className="mt-5 grid gap-4">
            {asks.rows.map((a) => (
              <li key={a.id} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{a.ask_no} · {a.status}</p>
                <p className="mt-1 text-[14px] text-muted">{a.id}</p>
                <p className="mt-2 whitespace-pre-wrap">{a.raw_text}</p>
                {a.status === "open" && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <StudioReasonForm action={triageAskAction} hidden={{ id: a.id, status: "accepted" }} submit="Accept" />
                    <StudioReasonForm action={triageAskAction} hidden={{ id: a.id, status: "duplicate" }} submit="Duplicate"
                      extra={<DuplicatePick id={a.id} others={open.filter((o) => o.id !== a.id)} />} />
                    <StudioReasonForm action={triageAskAction} hidden={{ id: a.id, status: "declined" }} submit="Decline" />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
    </>
  );
}

function DuplicatePick({ id, others }: { id: string; others: { id: string; ask_no: string }[] }) {
  return (
    <div className="field">
      <label htmlFor={`dup-${id}`}>Existing ask this duplicates</label>
      <select id={`dup-${id}`} name="dup" className="input" required defaultValue="">
        <option value="" disabled>Pick an ask</option>
        {others.map((o) => <option key={o.id} value={o.id}>{o.ask_no} · {o.id}</option>)}
      </select>
    </div>
  );
}
