"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Badge } from "@core/ui/badge";
import { Button, buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { removeSeat } from "../actions/remove-seat";
import { setSeatRole } from "../actions/set-seat-role";
import type { SeatError, SeatState, TeamSeat } from "../domain/team-seats";

// One person on the plan. Only the owner changes roles; managers and the owner can take people off.
export function SeatRow({ seat, isOwner }: { seat: TeamSeat; isOwner: boolean }) {
  const t = useT();
  const [error, setError] = useState<SeatError | null>(null);
  const [busy, start] = useTransition();
  const run = (job: () => Promise<SeatState>) => start(async () => {
    const r = await job().catch((): SeatState => ({ error: "failed" }));
    setError(r.error ?? null);
  });
  const next = seat.role === "manager" ? "member" : "manager";
  return (
    <li className="grid gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-semibold">{seat.display_name ?? seat.email ?? t("seats.someone")}</span>
        <Badge>{t(`seats.${seat.role}`)}</Badge>
        {!seat.accepted_at && <Badge tone="warn">{t("seats.waiting")}</Badge>}
      </div>
      {seat.display_name && seat.email && <p className="break-words text-[15px] text-muted">{seat.email}</p>}
      {error && <p role="alert" className="error-box">{t(`seats.err.${error}`)}</p>}
      {seat.role !== "owner" && (
        <div className="flex flex-wrap gap-2">
          {isOwner && <Button size="sm" disabled={busy} onClick={() => run(() => setSeatRole(seat.seat_id, next))}>{t(next === "manager" ? "seats.makeManager" : "seats.makeMember")}</Button>}
          <form action={() => run(() => removeSeat(seat.seat_id))}>
            <ConfirmButton label={t("seats.remove")} confirmLabel={t("seats.removeSure")} className={buttonClass("ghost", "sm")} />
          </form>
        </div>
      )}
    </li>
  );
}
