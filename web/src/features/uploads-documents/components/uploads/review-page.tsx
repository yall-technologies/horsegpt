"use client";
import { useCallback, useRef, useState } from "react";
import type { Extraction, FileInfo, Proposal } from "../../domain/extract-core";
import { Icon } from "@core/ui/icons";
import { AddsBar, AddsPanel } from "./adds-panel";
import { FileCard } from "./file-card";
import { ReviewProgress } from "./progress";
import { UploadReview, type ReviewState } from "./upload-review";

// A saved review opened again ("Save later"), with the What this adds list beside it on wide screens.
export function UploadReviewPage({ uploadId, proposal, files, note, extractions }: { uploadId: string; proposal: Proposal; files: FileInfo[]; note: string | null; extractions?: Extraction[] }) {
  const [state, setState] = useState<ReviewState | null>(null);
  const onState = useCallback((s: ReviewState) => setState(s), []);
  const saveRef = useRef<(() => void) | null>(null);
  return (
    <div className="-mx-4 md:mx-0">
      {!state?.saved && <AddsBar proposal={proposal} />}
      <div className="grid grid-cols-1 gap-6 px-4 pt-3 md:px-0 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[24px] md:text-[26px]">{proposal.subject ? `${proposal.subject}: check before saving` : "Check before saving"}</h1>
            {state && !state.saved && <ReviewProgress answered={state.answered} total={state.total} />}
          </div>
          <div className="mb-4 grid justify-items-end gap-2">
            <div className="flex w-full flex-col items-end gap-2 md:flex-row md:flex-wrap md:justify-end">
              {files.map((f) => <FileCard key={f.name} info={f} />)}
            </div>
            {note && <p data-no-translate className="max-w-[88%] whitespace-pre-wrap rounded-[22px] bg-soft px-[18px] py-3 text-[16.5px] long-text">{note}</p>}
          </div>
          <UploadReview uploadId={uploadId} proposal={proposal} extractions={extractions} onState={onState} saveRef={saveRef} />
        </div>
        {!state?.saved && (
          <aside aria-label="What this adds" className="hidden self-start rounded-[16px] border border-line bg-side p-5 lg:block">
            <AddsPanel proposal={proposal} footer={state?.done ? (
              <button type="button" onClick={() => saveRef.current?.()}
                className="mt-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] bg-teal px-5 font-semibold text-white hover:bg-teal-dark">
                <Icon name="check" />Save to {proposal.subject || "your records"}&apos;s page
              </button>
            ) : <p className="mt-2 text-[15px] text-muted">Answer the checks to save.</p>} />
          </aside>
        )}
      </div>
    </div>
  );
}
