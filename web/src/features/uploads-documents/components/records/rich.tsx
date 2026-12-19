import { Fragment } from "react";

// Text from the review with **NAME** marks: names in bold. Plain text otherwise (never HTML).
export function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i} className="font-bold">{p}</strong> : <Fragment key={i}>{p}</Fragment>))}</>;
}
