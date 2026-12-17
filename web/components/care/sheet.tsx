"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon, type IconName } from "@/components/ui/icons";

// A button that opens a form in a sheet (bottom sheet on phones, centered panel on laptops).
// Native <dialog>: Escape closes, focus stays inside, and focus goes back to the button after.
export function Sheet({ label, title, icon = "plus", variant = "primary", buttonClassName, startOpen, closeKey, children }: {
  label: ReactNode; title: string; icon?: IconName; variant?: ButtonVariant; buttonClassName?: string; startOpen?: boolean; closeKey?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(Boolean(startOpen));
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);
  const close = () => ref.current?.close();
  useEffect(() => { if (closeKey) ref.current?.close(); }, [closeKey]);
  return (
    <>
      <Button variant={variant} icon={icon} onClick={() => setOpen(true)} className={buttonClassName} aria-haspopup="dialog">{label}</Button>
      <dialog ref={ref} aria-labelledby={`${id}-t`} onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === ref.current) close(); }}
        className={cx("m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-ink/40",
          "md:m-auto md:max-h-[86dvh] md:w-[640px] md:rounded-[20px]")}>
        <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-card px-4 py-2 md:px-6">
          <h2 id={`${id}-t`} className="min-w-0 flex-1 truncate">{title}</h2>
          <button type="button" onClick={close} aria-label="Close" className="grid h-12 w-12 place-items-center rounded-[10px] hover:bg-soft">
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="p-4 pb-8 md:p-6">{open && children}</div>
      </dialog>
    </>
  );
}
