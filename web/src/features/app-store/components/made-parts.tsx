"use client";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { Block, Entry, HorseAnswer } from "../domain/blocks";
import type { RawAnswers } from "../domain/made-entry";
import { totalText } from "../domain/made-totals";
import { MadeBox, MadeChecklist } from "./made-box";

const isInput = (b: Block) => b.type === "field" || b.type === "checklist";

/** The parts of a made app in their order. The Save row goes under the last box to fill in. */
export function MadeParts({ blocks, raw, put, horses, entries, save, history }: {
  blocks: readonly Block[]; raw: RawAnswers; put: (key: string, value: string | string[]) => void; horses: readonly HorseAnswer[]; entries: readonly Entry[];
  save: ReactNode; history: ReactNode;
}) {
  const last = blocks.findLastIndex(isInput);
  const part = (b: Block) => {
    if (b.type === "words") return <p className="long-text whitespace-pre-wrap">{b.text}</p>;
    if (b.type === "field") return <MadeBox block={b} raw={raw} put={put} horses={horses} />;
    if (b.type === "checklist") return <MadeChecklist block={b} raw={raw} put={put} />;
    if (b.type === "total") return <p className="rounded-[14px] border border-line bg-side px-4 py-3"><span className="block text-[14px] text-muted">{b.label}</span><span className="num text-[20px] font-semibold">{totalText(b, blocks, entries)}</span></p>;
    if (b.type === "link") return <Link href={b.to} className="inline-flex min-h-12 items-center rounded-[12px] border border-line bg-card px-4 font-semibold">{b.label}</Link>;
    return history;
  };
  return blocks.map((b, at) => <Fragment key={at}>{part(b)}{at === last && save}</Fragment>);
}
