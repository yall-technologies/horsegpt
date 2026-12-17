"use client";
import { useEffect, useState, type ComponentProps } from "react";
import { AddRecordForm } from "./add-record-form";
import { Sheet } from "./sheet";

type SheetProps = Omit<ComponentProps<typeof Sheet>, "children" | "closeKey">;

// "Add a record" in a sheet: closes after a save and shows the result as a status toast at the top.
export function AddRecordSheet({ form, ...sheet }: SheetProps & { form: Omit<ComponentProps<typeof AddRecordForm>, "onDone"> }) {
  const [n, setN] = useState(0);
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <>
      <Sheet {...sheet} closeKey={n}>
        <AddRecordForm {...form} onDone={(m) => { setN((x) => x + 1); setToast(m); }} />
      </Sheet>
      {toast && (
        <p role="status" className="fixed inset-x-4 top-4 z-50 mx-auto max-w-[560px] rounded-[14px] border border-line bg-card px-4 py-3 text-[16px] font-semibold text-ink shadow-[var(--shadow-pop)]">{toast}</p>
      )}
    </>
  );
}
