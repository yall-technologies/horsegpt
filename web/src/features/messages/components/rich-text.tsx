import { pieces } from "../domain/rich-text";

// A message's text with *bold*, _italic_, ~strike~ and `code` shown (only when sent as rich text).
export function RichText({ text, rich }: { text: string; rich: boolean }) {
  if (!rich) return <p className="whitespace-pre-line long-text">{text}</p>;
  return (
    <p className="whitespace-pre-line long-text">
      {pieces(text).map((p, i) =>
        p.kind === "bold" ? <strong key={i}>{p.text}</strong>
        : p.kind === "italic" ? <em key={i}>{p.text}</em>
        : p.kind === "strike" ? <s key={i}>{p.text}</s>
        : p.kind === "code" ? <code key={i} className="rounded bg-soft px-1 font-mono text-[15px]">{p.text}</code>
        : <span key={i}>{p.text}</span>)}
    </p>
  );
}
