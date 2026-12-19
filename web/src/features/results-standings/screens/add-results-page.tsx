import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { Card } from "@core/ui/card";
import { TrustChip } from "@features/uploads-documents";
import { CsvImport } from "@/components/community/csv-import";
import { FileAdd } from "@/components/community/file-add";
import { TypedResult } from "@/components/community/typed-result";
import { Act } from "../components/act";
import { SayRunFields } from "../components/say-run-fields";
import { runAudienceDefault } from "../data/statbook-read";
import { FIELD } from "../config/limits";

export const addResultsMetadata: Metadata = { title: "Add results" };

const HOW = [
  { key: "photo", label: "Photo" }, { key: "pdf", label: "PDF" }, { key: "csv", label: "Spreadsheet" }, { key: "typed", label: "Type one" }, { key: "say", label: "Say it" },
] as const;

// Add missing results: snap the posted results, add a PDF or the producer's spreadsheet, or type one in.
// Every way ends with the member checking each row before anything is saved.
export async function AddResultsPage({ searchParams }: { searchParams: Promise<{ how?: string; event?: string; name?: string }> }) {
  const sp = await searchParams;
  const how = HOW.some((h) => h.key === sp.how) ? sp.how! : "photo";
  const eventId = sp.event && /^[0-9a-f-]{36}$/i.test(sp.event) ? sp.event : null;
  const eventName = sp.name?.slice(0, 200) ?? null;
  const q = (k: string) => `/add-results?how=${k}${eventId ? `&event=${eventId}` : ""}${eventName ? `&name=${encodeURIComponent(eventName)}` : ""}`;
  return (
    <div className="mx-auto grid max-w-[900px] gap-2">
      <PageHeader title="Add results" sub={<>Results your producer never reported still count here. Free, for every member.{eventName && <> For <strong>{eventName}</strong>.</>}</>} />
      <Tabs label="Ways to add results" current={how} items={HOW.map((h) => ({ key: h.key, label: h.label, href: q(h.key) }))} />
      <div className="grid gap-6 md:grid-cols-[1fr_260px] md:items-start">
        <div className="min-w-0">
          {how === "photo" && <FileAdd kind="photo" />}
          {how === "pdf" && <FileAdd kind="pdf" />}
          {how === "csv" && <CsvImport eventId={eventId} eventName={eventName} />}
          {how === "typed" && <TypedResult eventName={eventName} />}
          {how === "say" && (
            <Act act="run_add" back="/results" submit="Save run" variant="primary">
              <SayRunFields audience={await runAudienceDefault()} today={new Date().toISOString().slice(0, FIELD.date)} />
            </Act>
          )}
        </div>
        <Card tone="cream" className="grid gap-2 text-[15px]">
          <h2 className="text-[17px]">What happens next</h2>
          <p>You check each row and match the horse. Then it shows as <strong>Pending</strong> for 14 days and becomes official unless someone disputes it with proof.</p>
          <p className="flex flex-wrap items-center gap-1.5">With a photo, PDF or sheet: <TrustChip level={4} /></p>
          <p className="flex flex-wrap items-center gap-1.5">Typed with no proof: <TrustChip level={5} /></p>
          <p>Vaulting, Arabian racing, mule racing, mounted shooting or working equitation? <Link href="/add-results/sports">Add those here</Link>.</p>
          <p>Running the event? <Link href="/producer">Use the producer dashboard</Link> and your results count as Producer verified.</p>
        </Card>
      </div>
    </div>
  );
}
