import type { ComponentProps } from "react";
import { ErrorState } from "@core/ui/error-state";

/** A card that opens: no empty space while it is shut. */
export const FOLD = "min-w-0 rounded-[16px] border border-line bg-card px-4 py-2 md:px-5";
export const CARD = "grid min-w-0 gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5";

export const LoadFailed = () => <ErrorState title="This list didn't load." body="Reload the page to try again." />;

/** A tick box with its words, big enough to tap. */
export function Check({ label, ...rest }: { label: string } & ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="h-5 w-5 shrink-0" {...rest} />
      <span>{label}</span>
    </label>
  );
}
