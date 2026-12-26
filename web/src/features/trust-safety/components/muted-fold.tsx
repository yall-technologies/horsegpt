import type { ReactNode } from "react";

// Something from a person I muted: one quiet line that opens on a tap, so nothing is lost. Not muted: shown as it is.
export function MutedFold({ on, name, children }: { on: boolean; name: string; children: ReactNode }) {
  if (!on) return children;
  return (
    <details className="w-full rounded-[14px] border border-line bg-side px-3">
      <summary className="flex min-h-12 cursor-pointer items-center text-[15px] text-muted long-text">You muted {name}. Tap to show this.</summary>
      <div className="pb-3">{children}</div>
    </details>
  );
}
