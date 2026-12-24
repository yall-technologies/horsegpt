"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { acceptSeat } from "../actions/accept-seat";
import type { SeatError, SeatState } from "../domain/team-seats";

export function AcceptSeatButton({ seatId }: { seatId: string }) {
  const t = useT();
  const [error, setError] = useState<SeatError | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="grid gap-2">
      {error && <p role="alert" className="error-box">{t(`seats.err.${error}`)}</p>}
      <Button variant="primary" disabled={busy} className="w-full sm:w-auto sm:justify-self-start"
        onClick={() => start(async () => setError((await acceptSeat(seatId).catch((): SeatState => ({ error: "failed" }))).error ?? null))}>
        {t("seats.accept")}
      </Button>
    </div>
  );
}
