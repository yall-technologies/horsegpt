import { ErrorState } from "@core/ui/error-state";
import { LinkEditor } from "@features/uploads-documents";
import { linksFor } from "@features/uploads-documents/server";
import type { PatternSize, RunDetail } from "../../domain/run-types";
import { Angles } from "./angles";
import { FactsList } from "./facts-list";
import type { RunData } from "./load-run";
import { OfficialTime } from "./official-time";
import { RunFactsForm } from "./run-facts-form";

/** The rider changes the facts here; everybody else reads them. */
export async function RunDetails({ run, data, patternName, size }: { run: RunDetail; data: RunData; patternName: string; size: PatternSize | null }) {
  const links = run.mine ? (await linksFor("video", [run.log_id])).get(run.log_id) ?? [] : [];
  return (
    <>
      {run.mine ? (
        <>
          {data.matches.failed && <ErrorState title="Results didn't load." body="You can still type the official time. Reload the page to try again." />}
          <OfficialTime logId={run.log_id} officialMs={run.official_ms} matches={data.matches.rows} />
          <RunFactsForm key={run.log_id} run={run} horses={data.horses} patterns={data.patterns} ground={data.rules.ground} tags={data.rules.tags} tagsMax={data.rules.tagsMax} />
          <LinkEditor source="video" sourceId={run.log_id} initial={links} path={`/video/${run.log_id}`} />
        </>
      ) : (
        <FactsList run={run} patternName={patternName} sizeName={size?.name ?? null} />
      )}
      <Angles logId={run.log_id} angles={run.angles} mine={run.mine} canAdd={data.switches.record} />
    </>
  );
}
