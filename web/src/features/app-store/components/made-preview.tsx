"use client";
import { useState } from "react";
import type { Block } from "../domain/blocks";
import type { RawAnswers } from "../domain/made-entry";
import { MadeParts } from "./made-parts";

/** The app as members will see it. Typing works; nothing is saved. */
export function MadePreview({ blocks }: { blocks: readonly Block[] }) {
  const [raw, setRaw] = useState<RawAnswers>({});
  return (
    <div role="group" aria-label="How it looks" className="grid grid-cols-1 gap-4 rounded-[16px] border border-dashed border-control-line bg-main p-4">
      <p className="text-[14px] text-muted">This is only a look. Nothing you type here is saved.</p>
      <MadeParts blocks={blocks} raw={raw} horses={[]} entries={[]} put={(key, value) => setRaw((r) => ({ ...r, [key]: value }))} save={null}
        history={<p className="text-muted">Saved entries show here.</p>} />
    </div>
  );
}
