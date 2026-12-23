"use client";
import { useCallback, useRef, useState } from "react";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { useDismiss } from "@core/ui/use-dismiss";
import { useT } from "@core/i18n/client";
import type { PresetLabels } from "@core/ai/model-route";

export type ModelChoice = "fast" | "deep";

// Which AI answers: Fast or Deep. Sits in the middle of the chat's top bar and opens downward.
export function ModelPicker({ model, onModel, labels }: { model: ModelChoice; onModel: (m: ModelChoice) => void; labels: PresetLabels }) {
  const deepAvailable = labels.deep !== null;
  const name = (m: ModelChoice) => labels[m] ?? (m === "deep" ? "HorseGPT Deep" : "HorseGPT");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const t = useT();
  const option = (m: ModelChoice, sub: string, disabled = false) => (
    <button type="button" role="menuitemradio" aria-checked={model === m} aria-disabled={disabled || undefined}
      onClick={() => { if (!disabled) { onModel(m); setOpen(false); } }}
      className={cx("flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left", disabled ? "cursor-not-allowed" : "hover:bg-soft")}>
      <span className="min-w-0 flex-1">
        <span className={cx("block text-[15px] font-semibold", disabled && "text-muted")}>{name(m)}</span>
        <span className="block text-[13.5px] text-muted">{sub}</span>
      </span>
      {model === m && <Icon name="check" className="mt-0.5 text-teal" />}
    </button>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
        aria-label={t("chat.changeModel", { model: name(model) })}
        className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[16px] font-semibold text-ink hover:bg-soft">
        {name(model)}<Icon name="chevronDown" size={16} className="text-muted" />
      </button>
      {open && (
        <div role="menu" aria-label={t("chat.model")}
          className="absolute left-1/2 top-full z-30 mt-2 w-72 -translate-x-1/2 rounded-[16px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {option("fast", t("chat.fastSub"))}
          {option("deep", deepAvailable ? t("chat.deepSub") : t("chat.deepOff"), !deepAvailable)}
        </div>
      )}
    </div>
  );
}
