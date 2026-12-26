"use client";
import { useOptimistic, useState, useTransition } from "react";
import { Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import { tickFeed } from "../actions/tick-feed";
import { tickJob } from "../actions/tick-job";

/** A big box to tick with a glove on. It shows at once and goes back if it didn't save. */
export function TickBox({ what, barn, id, on, label, more }: { what: "job" | "feed"; barn: string; id: string; on: boolean; label: string; more?: string }) {
  const [shown, show] = useOptimistic(on);
  const [wrong, setWrong] = useState("");
  const [busy, start] = useTransition();
  const flip = () => start(async () => {
    show(!on);
    const r = await (what === "job" ? tickJob(barn, id, !on) : tickFeed(id, !on)).catch(() => ({ ok: false, message: "No signal. That tick didn't save: try again." }));
    setWrong(r.ok ? "" : r.message);
  });
  return (
    <>
      <button type="button" role="checkbox" aria-checked={shown} aria-busy={busy} onClick={flip}
        className={cx("flex min-h-14 w-full items-center gap-3 rounded-[12px] border-[1.5px] px-3.5 py-2 text-left", shown ? "border-ok-line bg-ok-soft" : "border-line bg-card hover:bg-soft")}>
        <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2", shown ? "border-ok bg-ok text-white" : "border-line bg-white")}>{shown && <Icon name="check" size={18} />}</span>
        <span className="min-w-0 flex-1"><span className="long-text block font-semibold">{label}</span>{more && <span className="long-text block text-[15px] text-muted">{more}</span>}</span>
      </button>
      {wrong && <p role="alert" className="text-error">{wrong}</p>}
    </>
  );
}
