// Where a fact on a horse record came from: shown as a small tag next to it.
export type SourceKind = "paper" | "report" | "registry" | "upload" | "confirmed" | "web";

export type SourceTag = { kind: SourceKind; label: string };

export const SOURCE: Record<SourceKind, SourceTag> = {
  paper: { kind: "paper", label: "From registration paper" },
  report: { kind: "report", label: "From Equistat PDF" },
  registry: { kind: "registry", label: "Registry data" },
  upload: { kind: "upload", label: "From your upload" },
  confirmed: { kind: "confirmed", label: "You confirmed" },
  web: { kind: "web", label: "From the web" },
};
