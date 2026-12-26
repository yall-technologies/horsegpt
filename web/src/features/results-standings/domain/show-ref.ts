// "venue:Sample Arena" in the address names the place or the producer a look back goes by.
export type At = { what: "venue" | "producer"; name: string };
const NAME_MAX = 160;
export function readAt(text: string | undefined): At | null {
  const [what, ...rest] = (text ?? "").split(":");
  const name = rest.join(":").trim().slice(0, NAME_MAX);
  return (what === "venue" || what === "producer") && name ? { what, name } : null;
}
export const atText = (a: At) => `${a.what}:${a.name}`;
export const chanceHref = (o: { a?: string; at?: At }) => `/results/chances?${new URLSearchParams({ ...(o.a ? { a: o.a } : {}), ...(o.at ? { at: atText(o.at) } : {}) })}`;
