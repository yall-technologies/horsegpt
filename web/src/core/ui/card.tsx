import type { ComponentProps } from "react";
import { cx } from "@core/ui/cx";

// White card with the warm line and 16px corners. tone="cream" is the helper/side tone.
export function Card({ tone = "white", pad = true, className, ...rest }:
  { tone?: "white" | "cream"; pad?: boolean } & ComponentProps<"div">) {
  return (
    <div
      className={cx("rounded-[16px] border border-line", tone === "cream" ? "bg-side" : "bg-card", pad && "p-4 md:p-5", className)}
      {...rest}
    />
  );
}
