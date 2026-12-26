import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { getTz } from "@core/config/tz";
import { safeTz } from "@/lib/care-dates";
import { whenIn } from "@/lib/producer-core";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { divisionChecks, oneSheet, sheetResults, sheetRows } from "../data/sheet-read";
import { isFlagged, rowProblems, sheetState } from "../domain/sheet-words";
import { Line, Section, linkClass } from "./section";
import { SheetRows, SheetMoney } from "./sheet-rows";
import { SheetActions } from "./sheet-actions";
import { SheetResults } from "./sheet-results";

export const sheetMetadata: Metadata = { title: "Results sheet" };

export async function SheetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ check?: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const [{ id }, { check }] = await Promise.all([params, searchParams]);
  const found = await oneSheet(id);
  if (found.failed) return <ErrorState title="This sheet can't be read right now" body="Nothing is lost. Try again in a minute." />;
  const { sheet, eventName, canRun } = found;
  if (!sheet) notFound();
  const checking = check === "1";
  const [rows, checks, results] = await Promise.all([
    sheetRows(id), checking ? divisionChecks(id) : null, sheet.status === "published" && canRun ? sheetResults(id) : null,
  ]);
  const tz = safeTz(await getTz());
  const by = new Map((checks?.rows ?? []).map((c) => [c.row_no, c]));
  const flagged = rows.rows.filter(isFlagged).length;
  const toFix = rows.rows.filter((r) => rowProblems(r, by.get(r.row_no)).length > 0).length;
  const off = (checks?.rows ?? []).filter((c) => c.differs).length;
  return (
    <div className="mx-auto grid max-w-[900px] gap-6">
      <p><Link href="/producer/sheets" className={linkClass}>Back to results sheets</Link></p>
      <PageHeader title={sheet.file_name ?? "Results sheet"}
        sub={<>{eventName ?? "No event picked"} · Added {whenIn(sheet.created_at, tz)} · Version {sheet.version} · <strong>{sheetState(sheet.status)}</strong></>} />
      {sheet.status === "revoked" && <Line>Taken back{sheet.revoked_at ? ` ${whenIn(sheet.revoked_at, tz)}` : ""}. {sheet.revoke_reason ? `Reason: ${sheet.revoke_reason}` : ""}</Line>}
      <Section id="rows" title="Rows" sub={flagged ? `Rows with problems: ${flagged}` : undefined}>
        {rows.failed ? <ErrorState title="The rows can't be read right now" body="Try again in a minute." />
          : !rows.rows.length ? <Line>This sheet has no rows.</Line>
          : <SheetRows rows={rows.rows} checks={by} />}
        {rows.rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href={`/producer/sheets/${id}?check=1#check`}>Check the payout and divisions</ButtonLink>
            {toFix > 0 && <a className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4" href={`/producer/sheets/${id}/problems`} download>Download the rows to fix</a>}
          </div>
        )}
      </Section>
      {checks && (
        <Section id="check" title="Payout and divisions">
          {checks.failed ? <ErrorState title="The check didn't run" body="Try again in a minute." /> : (
            <>
              <Line>{off ? `Rows where the division on the sheet differs from the times: ${off}. See the rows above.`
                : checks.rows.length ? "No division differs from the times." : "There are no times to check divisions with."}</Line>
              <SheetMoney rows={rows.rows} />
            </>
          )}
        </Section>
      )}
      {canRun && <SheetActions sheet={sheet} mine={found.mine} flagged={flagged} rows={rows.rows.length} />}
      {results && <SheetResults results={results} eventId={sheet.event_id} />}
    </div>
  );
}
