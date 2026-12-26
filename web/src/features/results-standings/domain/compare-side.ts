// "horse:barrel:sample quick dash" in the address names one side of a comparison.
export type Side = { kind: "horse" | "rider"; src: "equine" | "barrel" | "prca"; ref: string };
const KINDS = ["horse", "rider"] as const;
const SOURCES = ["equine", "barrel", "prca"] as const;
const REF_MAX = 120;

export function readSide(text: string | undefined): Side | null {
  const [k, s, ...rest] = (text ?? "").split(":");
  const kind = KINDS.find((x) => x === k);
  const src = SOURCES.find((x) => x === s);
  const ref = rest.join(":").trim().slice(0, REF_MAX);
  return kind && src && ref ? { kind, src, ref } : null;
}
export const sideText = (s: Side) => `${s.kind}:${s.src}:${s.ref}`;
export const compareHref = (a: Side, b?: Side) => `/results/compare?${new URLSearchParams({ a: sideText(a), ...(b ? { b: sideText(b) } : {}) })}`;
