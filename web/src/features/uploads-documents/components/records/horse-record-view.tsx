import type { HorseRecordData } from "../../domain/extract-core";
import { SectionCard } from "./section-card";
import { PeopleCard, ResultsCard } from "./sections";
import { PedigreeCard } from "./pedigree-card";
import { EarningsCard } from "./earnings-card";
import { LaterResultsCard } from "./later-results-card";
import { OffspringCards } from "./offspring-cards";
import { MediaCard } from "./media-card";

export function HorseRecordView({ record, recordId, tab = "overview", photoUrl, links }: {
  record: HorseRecordData; recordId?: string; tab?: string; photoUrl?: string | null; links?: Record<string, string>;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:gap-5">
      {(tab === "overview" || tab === "pedigree") && (
        <>
          {tab === "overview" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-4">
              <PeopleCard record={record} />
              <ResultsCard record={record} />
            </div>
          )}
          <PedigreeCard record={record} />
        </>
      )}
      {(tab === "overview" || tab === "results") && (
        <>
          {tab === "results" && <ResultsCard record={record} />}
          <EarningsCard record={record} />
          <LaterResultsCard record={record} recordId={recordId} />
          <OffspringCards record={record} />
        </>
      )}
      {(tab === "overview" || tab === "media") && <MediaCard media={record.media} links={links} />}
      {tab === "notes" && (
        <SectionCard title="Notes">
          <p className="text-muted">No notes yet. Ask in chat to add one, for example &quot;note that he pulls left at the first barrel&quot;.</p>
        </SectionCard>
      )}
    </div>
  );
}
