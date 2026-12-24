import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Field, TextInput } from "@/components/care/fields";
import { ActForm } from "@/components/events-extra/act-form";
import { TimingImport } from "@/components/events-extra/timing-import";
import { eventClasses, stagedRows, timingUploads } from "@/lib/data/events-extra";
import { need } from "@core/data/need";
import { discardUploadAction, publishTimingAction, removeRowAction } from "../../../actions";

export async function TimingTab({ id, hidden }: { id: string; hidden: Record<string, string> }) {
  const [cls, ups] = await Promise.all([eventClasses(id), timingUploads(id)]);
  if (ups.state === "missing") return <EmptyState icon="doc" title="Timing files aren't switched on yet" body="Nothing is lost. Check back soon." />;
  const drafts = ups.rows.filter((u) => u.status === "uploaded");
  const done = ups.rows.filter((u) => u.status !== "uploaded");
  const draftRows = await Promise.all(drafts.map((u) => stagedRows(u.id)));
  return (
    <>
      <Card className="grid gap-3">
        <h2>Import a timing file</h2>
        <TimingImport eventId={id} classes={cls.rows.map((c) => ({ id: c.id, name: c.name }))} />
        <p className="text-[14.5px] text-muted">Live links straight from a timer need each maker&apos;s own connection, so for now export the file from the timer or scoring software and add it here.</p>
      </Card>
      {ups.state === "error" && <ErrorState title="Timing files can't be read right now" body="Try again in a minute." />}
      {drafts.map((u, i) => (
        <section key={u.id} aria-labelledby={`d-${u.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`d-${u.id}`} className="min-w-0 flex-1 long-text">Draft: {u.class_name ?? "Class"} · {u.file_name}</h2>
            {u.flagged > 0 ? <Badge tone="warn">{u.flagged} to fix</Badge> : <Badge tone="ok">Ready to publish</Badge>}
          </div>
          <div className="overflow-x-auto rounded-[12px] border border-line" tabIndex={0} role="region" aria-label={`Draft rows for ${u.class_name ?? "this class"}`}>
            <table className="w-full min-w-[640px] text-left text-[15px]">
              <caption className="sr-only">Draft rows for {u.class_name ?? "this class"}</caption>
              <thead className="bg-side"><tr>{["Place", "Back", "Rider", "Horse", "Time", "Match", ""].map((h, k) => <th key={k} scope="col" className="px-3 py-2 font-semibold">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
              <tbody>
                {need(draftRows[i], "draftRows[i]").rows.map((r) => {
                  const bad = (r.issues ?? []).length > 0 || r.match_status === "needs_review";
                  return (
                    <tr key={r.id} className="border-t border-line align-top">
                      <td className="px-3 py-2 num font-semibold">{r.place ?? "—"}</td>
                      <td className="px-3 py-2 num">{r.back_number ?? ""}</td>
                      <td className="px-3 py-2">{r.rider_name ?? ""}</td>
                      <td className="px-3 py-2">{r.horse_name ?? ""}</td>
                      <td className="px-3 py-2 num">{r.time_text ?? ""}{r.raw?.penalties ? <span className="block text-[13.5px] text-muted">incl. {r.raw.penalties}s penalty</span> : null}</td>
                      <td className="px-3 py-2 text-[14.5px]">
                        {r.match_status === "matched" ? "Matched to an entry" : r.match_status === "needs_review" ? <strong className="text-error">Check: {r.raw?.note}</strong> : "No entry found"}
                        {r.raw?.note && r.match_status === "matched" && <span className="block text-muted">{r.raw.note}</span>}
                        {(r.issues ?? []).map((x) => <span key={x} className="block font-semibold text-error">{x}</span>)}
                      </td>
                      <td className="px-3 py-2">
                        {bad && <ActForm action={removeRowAction} sure="Tap again to remove" hidden={{ ...hidden, upload: u.id, row: r.id }} variant="ghost" size="sm" inline note={false}
                          submit={<>Remove<span className="sr-only"> row {r.row_no}</span></>} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
            <ActForm action={publishTimingAction} hidden={{ ...hidden, upload: u.id }} submit="Publish results">
              <Field label="Your name, to confirm you have the right to post these times" htmlFor={`pn-${u.id}`}>
                <TextInput id={`pn-${u.id}`} name="name" required maxLength={120} autoComplete="name" />
              </Field>
            </ActForm>
            <ActForm action={discardUploadAction} sure="Tap again to delete" hidden={{ ...hidden, upload: u.id }} submit="Throw away draft" variant="ghost" />
          </div>
        </section>
      ))}
      {done.length > 0 && (
        <section aria-labelledby="pub-h" className="grid gap-2">
          <h2 id="pub-h">Published files</h2>
          <ul className="grid gap-2">
            {done.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-4 py-3">
                <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{u.class_name ?? "Class"}</span> · {u.file_name} · {u.rows} rows</span>
                <Badge tone={u.status === "published" ? "ok" : "neutral"}>{u.status === "published" ? "Published" : u.status === "confirmed" ? "Publishing" : u.status}</Badge>
              </li>
            ))}
          </ul>
          <ButtonLink href={`/event/${id}`} variant="secondary" className="justify-self-start">See results on the event page</ButtonLink>
        </section>
      )}
    </>
  );
}
