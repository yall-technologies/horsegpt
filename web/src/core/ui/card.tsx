import type { ComponentProps } from "react";
import { cx } from "@core/ui/cx";

// A white group on the canvas (globals.css takes its outline away). tone="cream" is the quiet helper tone.
export function Card({ tone = "white", pad = true, className, ...rest }:
  { tone?: "white" | "cream"; pad?: boolean } & ComponentProps<"div">) {
  return (
    <div
      className={cx("rounded-[16px] border border-line", tone === "cream" ? "bg-side" : "bg-card", pad && "p-4", className)}
      {...rest}
    />
  );
}
