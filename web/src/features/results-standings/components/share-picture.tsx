"use client";
import { useState } from "react";
import Image from "next/image";
import { Icon, buttonClass } from "@core/ui";
import { PICTURE, pictureHref } from "../domain/picture";

/** The page as a picture for a text, a story or a post: look at it, then share it or save it. It loads once somebody opens it. */
export function SharePicture({ path, what }: { path: string; what: string }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const canShare = file !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  async function show() {
    if (open || link) { setOpen((o) => !o); return; }
    setOpen(true);
    setMsg("Making the picture.");
    try {
      const r = await fetch(pictureHref(path));
      if (!r.ok) throw new Error(String(r.status));
      const made = new File([await r.blob()], "horsegpt-result.png", { type: "image/png" });
      setFile(made);
      setLink(URL.createObjectURL(made));
      setMsg(null);
    } catch { setOpen(false); setMsg("The picture didn't load. Try again."); }
  }
  async function share() {
    if (!file) return;
    try { await navigator.share({ files: [file] }); setMsg("Shared."); }
    catch (e) { if ((e as Error).name !== "AbortError") setMsg("This phone couldn't share it. Save it instead."); }
  }
  return (
    <div className="inline-grid justify-items-start gap-2">
      <button type="button" onClick={() => void show()} aria-expanded={open} className={buttonClass("ghost", "sm", "rounded-full")}><Icon name="photo" size={18} />Picture to share</button>
      {open && link && (
        <div className="grid max-w-[340px] gap-2">
          <Image src={link} width={PICTURE.width} height={PICTURE.height} unoptimized alt={`Picture of ${what}`} className="h-auto w-full rounded-[14px] border border-line" />
          <div className="flex flex-wrap gap-2">
            {canShare && <button type="button" onClick={() => void share()} className={buttonClass("primary", "sm")}>Share picture</button>}
            <a href={link} download="horsegpt-result.png" className={buttonClass("secondary", "sm")}>Save picture</a>
          </div>
        </div>
      )}
      <p aria-live="polite" className="text-[14px] text-muted empty:hidden">{msg}</p>
    </div>
  );
}
