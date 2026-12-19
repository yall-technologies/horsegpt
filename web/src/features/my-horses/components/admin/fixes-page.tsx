import type { Metadata } from "next";
import { supabaseServer } from "@core/supabase/server";
import { Card, EmptyState, ErrorState } from "@core/ui";
import { myHorsesAdminAction } from "../../actions/admin-action";
import { sourceWords } from "../../domain/fact-words";
import { ISO_DATE_CHARS } from "../../domain/text-limits";
import { MyHorsesAdminShell } from "./admin-shell";

export const fixesAdminMetadata: Metadata = { title: "Fix requests (admin)" };
const BACK = "/admin/my-horses/fixes";
type Fix = { id: string; animal_id: string; horse: string; field: string; label: string | null; suggested: string | null; current_value: string | null;
  note: string | null; link: string | null; locked_by: string | null; reporter: string | null; created_at: string };

// /admin/my-horses/fixes: owners asking to change a locked fact (papers or DNA say otherwise). Accept writes the
// change as an admin fact and keeps the field locked; Turn down leaves the horse as it is. Both go in the audit log.
export async function FixesAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const note = await searchParams;
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_horse_fixes");
  const rows = (data ?? []) as Fix[];
  return (
    <MyHorsesAdminShell here={BACK} title="Fix requests" sub="Changes owners asked for on locked horse facts, oldest first." note={note}>
      {error ? <ErrorState title="Fix requests didn't load" body="Reload the page to try again." />
        : rows.length === 0 ? <EmptyState icon="check" title="No fix requests waiting" body="When an owner asks to change a locked fact, it shows here." />
        : (
          <ul className="grid gap-3">
            {rows.map((f) => (
              <li key={f.id}><Card className="grid gap-2">
                <h2 className="text-[17px]">{f.horse}: {f.label ?? f.field}</h2>
                <dl className="grid gap-1 text-[15px] sm:grid-cols-[auto_1fr] sm:gap-x-3">
                  <dt className="text-muted">Now</dt><dd>{f.current_value ?? "Empty"}</dd>
                  <dt className="text-muted">Asked for</dt><dd className="font-semibold">{f.suggested ?? "Empty"}</dd>
                  <dt className="text-muted">Locked by</dt><dd>{f.locked_by ? sourceWords(f.locked_by) : "Not locked"}</dd>
                  <dt className="text-muted">Asked by</dt><dd>{f.reporter ?? "A member"} · <time dateTime={f.created_at}>{f.created_at.slice(0, ISO_DATE_CHARS)}</time></dd>
                  {f.note && <><dt className="text-muted">Why</dt><dd>{f.note}</dd></>}
                  {f.link && <><dt className="text-muted">Proof</dt><dd><a href={f.link} rel="noopener noreferrer nofollow" target="_blank">Open the proof</a></dd></>}
                </dl>
                <form action={myHorsesAdminAction} className="grid gap-2">
                  <input type="hidden" name="back" value={BACK} /><input type="hidden" name="tool" value="fix" /><input type="hidden" name="fix" value={f.id} />
                  <div className="grid gap-1"><label htmlFor={`fx-${f.id}`}>Note to the owner (optional)</label><input id={`fx-${f.id}`} name="note" maxLength={300} className="input min-h-12" /></div>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" name="accept" value="1" className="btn btn-primary min-h-11">Accept change</button>
                    <button type="submit" name="accept" value="0" className="btn btn-secondary min-h-11">Turn down</button>
                  </div>
                </form>
              </Card></li>
            ))}
          </ul>
        )}
    </MyHorsesAdminShell>
  );
}
