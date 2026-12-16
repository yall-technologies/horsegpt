"use client";
import { useState, useTransition } from "react";
import { deleteExpenseAction, type MoneyResult } from "@/app/(app)/money/actions";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";

// Two taps to delete: "Remove", then "Tap again to remove".
export function DeleteExpense({ id, label }: { id: string; label: string }) {
  const [sure, setSure] = useState(false);
  const [result, setResult] = useState<MoneyResult>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant={sure ? "danger" : "ghost"} size="sm" disabled={pending} aria-label={sure ? `Tap again to remove ${label}` : `Remove ${label}`}
        onClick={() => { if (!sure) { setSure(true); return; } start(async () => { try { setResult(await deleteExpenseAction(id)); } catch { setResult({ ok: false, message: "No signal. Nothing was removed." }); } setSure(false); }); }}>
        {sure ? "Tap again to remove" : "Remove"}
      </Button>
      {result && !result.ok && <Note r={result} />}
    </>
  );
}
