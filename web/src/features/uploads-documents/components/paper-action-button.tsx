"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@core/i18n/client";
import { Button, type ButtonVariant } from "@core/ui/button";
import type { IconName } from "@core/ui/icons";
import type { PaperResult } from "../actions/paper-actions";
import { usePaperAction } from "./use-paper-action";

const ARMED_MS = 5000;

/** A button that changes one paper. With `sure` it asks for a second tap, so one slip of the thumb changes nothing. */
export function PaperActionButton({ action, label, sure, goTo, variant = "secondary", icon }: {
  action: () => Promise<PaperResult>; label: string; sure?: string; goTo?: string; variant?: ButtonVariant; icon?: IconName;
}) {
  const t = useT();
  const router = useRouter();
  const { busy, problem, run } = usePaperAction();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), ARMED_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  const tap = () => {
    if (sure && !armed) return setArmed(true);
    setArmed(false);
    run(action, goTo ? () => router.push(goTo) : undefined);
  };
  return (
    <span className="grid gap-1.5">
      <Button size="sm" variant={variant} icon={icon} onClick={tap} disabled={busy} aria-busy={busy} aria-live="polite" className="justify-self-start">
        {busy ? t("papers.working") : armed ? sure : label}
      </Button>
      {problem && <span role="alert" className="text-[15px] text-error">{problem}</span>}
    </span>
  );
}
