import { textParts } from "../../domain/text-parts";

export function MessageText({ body }: { body: string }) {
  return (
    <p className="whitespace-pre-wrap long-text" data-no-translate>
      {textParts(body).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="underline">{p.text}</a> : p.text))}
    </p>
  );
}
