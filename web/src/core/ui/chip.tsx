import type { ComponentProps } from "react";
import { cx } from "@core/ui/cx";

// Tap-able answer chip. "answer" is the big one for picking an answer (56px phone / 52px laptop);
// "suggest" is a smaller one for follow-up questions under a chat answer (still at least 44px).
export function Chip({ size = "answer", selected, className, type = "button", ...rest }:
  { size?: "answer" | "suggest"; selected?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type={type}
      aria-pressed={selected === undefined ? undefined : selected}
      className={cx(
        "inline-flex items-center gap-2 border font-semibold text-left transition-colors",
        size === "answer"
          ? "min-h-12 px-5 rounded-full text-[16px]"
          : "min-h-11 px-4 py-2 rounded-full text-[15px] font-medium",
        selected ? "bg-teal border-teal text-white" : "bg-soft border-transparent text-ink hover:bg-line",
        className,
      )}
      {...rest}
    />
  );
}
