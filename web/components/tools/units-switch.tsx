"use client";
import { setUnitsAction } from "@/app/(app)/tools/actions";
import { FormNote } from "@/components/care/fields";
import { cx } from "@/components/ui/cx";
import type { Units } from "@/lib/units-system";
import { useToolAction } from "./use-tool-action";

// US or metric, for every measurement in HorseGPT. Saves to the account and this device.
export function UnitsSwitch({ current, compact }: { current: Units; compact?: boolean }) {
  const [result, action, pending] = useToolAction(setUnitsAction);
  return (
    <form action={action} className="grid gap-2">
      <fieldset className="grid gap-2">
        <legend className={cx("font-semibold", compact ? "text-[15px]" : "mb-1")}>Units</legend>
        <div className="flex flex-wrap gap-2" role="group">
          {(["us", "metric"] as const).map((u) => (
            <button key={u} type="submit" name="units" value={u} disabled={pending} aria-pressed={current === u}
              className={cx("inline-flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] px-4 font-semibold",
                current === u ? "border-teal bg-teal text-white" : "border-line bg-card text-ink hover:bg-soft")}>
              {u === "us" ? "US: lb, miles, feet, hands" : "Metric: kg, km, metres, cm"}
            </button>
          ))}
        </div>
      </fieldset>
      <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
    </form>
  );
}
