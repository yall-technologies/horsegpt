"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";

export function FallDialog({ left, onOk, onHelp }: { left: number; onOk: () => void; onHelp: () => void }) {
  const id = useId();
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby={`${id}-fall`} aria-describedby={`${id}-fall-d`} className="fixed inset-0 z-[80] grid place-items-center bg-[#14201F]/85 p-4">
      <div className="grid w-full max-w-md gap-4 rounded-[20px] bg-card p-6 text-center">
        <h2 id={`${id}-fall`} className="text-[26px]">Are you OK?</h2>
        <p id={`${id}-fall-d`} className="text-[17px]">We&apos;ll alert your watchers with your location in <span className="num text-[28px] font-bold" aria-live="assertive">{left}</span> seconds.</p>
        <Button variant="primary" className="min-h-20 text-[22px]" autoFocus onClick={onOk}>I&apos;m OK</Button>
        <Button variant="danger" className="min-h-14" onClick={onHelp}>Send help now</Button>
      </div>
    </div>
  );
}
