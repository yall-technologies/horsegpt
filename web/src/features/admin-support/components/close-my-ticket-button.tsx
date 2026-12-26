"use client";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { closeMyTicket } from "../services/close-my-ticket";

// "My problem is solved": closes the member's own message so nobody keeps working on it.
export function CloseMyTicketButton({ id }: { id: string }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  return (
    <div className="grid justify-items-start gap-2">
      <Button icon="check" disabled={busy} onClick={() => start(async () => setFailed(!(await closeMyTicket(id).catch(() => ({ ok: false }))).ok))}>{t("ticket.solved")}</Button>
      {failed && <p role="alert" className="error-box">{t("ticket.failed")}</p>}
    </div>
  );
}
