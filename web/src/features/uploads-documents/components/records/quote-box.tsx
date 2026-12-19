// The exact words read from the paper, kept as printed (personal contact details already taken out).
export function QuoteBox({ label, text }: { label: string; text: string }) {
  return (
    <figure className="rounded-[10px] border-l-[3px] border-line-strong bg-soft px-3.5 py-2.5">
      <figcaption className="text-[13.5px] text-muted">{label}</figcaption>
      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono text-[14px] leading-[1.5] text-ink long-text">{text}</pre>
    </figure>
  );
}
