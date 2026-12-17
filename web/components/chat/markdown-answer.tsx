"use client";
import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { SourceChip, type Source } from "@/components/ui/source";
import { MARKER } from "@/lib/answer-format";

const CITE = "#source-";

// Turn "[1]" and "[1, 2]" into links the renderer below shows as numbered source chips.
function linkMarkers(text: string) {
  return text.replace(MARKER, (_, ids: string) => ids.split(",").map((n) => `[${n.trim()}](${CITE}${n.trim()})`).join(""));
}

// An answer written in Markdown (no raw HTML is ever rendered), with numbered source chips.
export const MarkdownAnswer = memo(function MarkdownAnswer({ text, sources }: { text: string; sources: Source[] }) {
  const components: Components = {
    a({ href, children }) {
      if (href?.startsWith(CITE)) {
        const id = Number(href.slice(CITE.length));
        const s = sources.find((x) => x.id === id);
        if (s) return <SourceChip source={s} />;
        return <span className="mx-0.5 inline-grid h-[22px] min-w-[22px] place-items-center rounded-[11px] bg-soft px-1.5 align-[2px] text-[12.5px] font-semibold text-muted">{id}</span>;
      }
      const outside = !!href && /^https?:\/\//.test(href);
      return <a href={href} target={outside ? "_blank" : undefined} rel={outside ? "noopener noreferrer" : undefined}>{children}</a>;
    },
    img() { return null; }, // no outside images inside answers
  };
  return (
    <div className="prose-answer" data-no-translate>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{linkMarkers(text)}</ReactMarkdown>
    </div>
  );
});
