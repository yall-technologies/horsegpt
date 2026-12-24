"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useT } from "@core/i18n/client";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { recognitionCtor } from "./recognition";
import { useDictation } from "./use-dictation";
import { useFocusedField } from "./use-focused-field";
import { MIC_SIZE, useSpotInField } from "./use-spot-in-field";

// One microphone for every box you can type words in, on every screen. It shows inside the box you are in.
export function SpeakButton() {
  const t = useT();
  const field = useFocusedField();
  const spot = useSpotInField(field);
  const { listening, trouble, start, stop } = useDictation();
  useEffect(() => stop, [field, stop]);
  if (!field || !spot || !recognitionCtor()) return null;
  const words = listening ? t("speak.listening") : trouble ? t(`speak.${trouble}`) : "";
  return createPortal(
    <div className="fixed z-[90]" style={spot}>
      <button type="button" tabIndex={-1} aria-pressed={listening} aria-label={t(listening ? "speak.stop" : "speak.start")}
        onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => (listening ? stop() : start(field))}
        style={{ width: MIC_SIZE, height: MIC_SIZE }}
        className={cx("grid place-items-center rounded-[10px]", listening ? "animate-pulse bg-teal text-white" : "text-muted hover:bg-soft hover:text-ink")}>
        <Icon name="mic" size={22} />
      </button>
      <p role="status" className={cx(words && "absolute right-0 top-full mt-1 w-max max-w-[260px] rounded-[10px] border border-line bg-card px-3 py-1.5 text-[14px] font-semibold text-ink shadow-[var(--shadow-pop)]")}>{words}</p>
    </div>,
    document.body,
  );
}
