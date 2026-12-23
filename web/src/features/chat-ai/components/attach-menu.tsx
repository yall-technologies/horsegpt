"use client";
import { useCallback, useRef, useState } from "react";
import { Icon } from "@core/ui/icons";
import { useDismiss } from "@core/ui/use-dismiss";
import { useT } from "@core/i18n/client";

// Files the + button takes: photos (HEIC from iPhones too), PDFs, videos, spreadsheets.
const ACCEPT = "image/*,.heic,.heif,application/pdf,video/*,.mov,.mp4,.csv,.xlsx,.xls";
const ACCEPT_NO_VIDEO = "image/*,.heic,.heif,application/pdf,.csv,.xlsx,.xls";

// The + button: "Photos and files" opens the file picker (several at once); "Take a photo" opens the
// camera on phones. Laptops can also drop files on the message box.
export function AttachMenu({ onPick, startOpen, camera, video, onVoice }: { onPick: (files: FileList | null) => void; startOpen?: boolean; camera: boolean; video: boolean; onVoice?: () => void }) {
  const [open, setOpen] = useState(Boolean(startOpen));
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const t = useT();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const item = (icon: "photo" | "camera", label: string, sub: string, input: "pick" | "cam") => (
    <button type="button" role="menuitem" onClick={() => { setOpen(false); (input === "cam" ? cam : pick).current?.click(); }}
      className="flex min-h-14 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left hover:bg-soft">
      <Icon name={icon} size={22} className="text-teal-dark" />
      <span><span className="block text-[15.5px] font-semibold">{label}</span><span className="block text-[13.5px] text-muted">{sub}</span></span>
    </button>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={t(video ? "chat.addFiles" : "chat.addFilesNoVideo")} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-line">
        <Icon name="plus" size={22} />
      </button>
      <input ref={pick} type="file" multiple accept={video ? ACCEPT : ACCEPT_NO_VIDEO} className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="attach-files"
        onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />
      {camera && <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />}
      {open && (
        <div role="menu" aria-label={t("chat.addFilesMenu")}
          className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-[16px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {item("photo", t("chat.photosFiles"), t(video ? "chat.photosFilesSub" : "chat.photosFilesSubNoVideo"), "pick")}
          {camera && item("camera", t("chat.takePhoto"), t("chat.takePhotoSub"), "cam")}
          {onVoice && (
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onVoice(); }}
              className="flex min-h-14 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left hover:bg-soft">
              <Icon name="mic" size={22} className="text-teal-dark" />
              <span><span className="block text-[15.5px] font-semibold">{t("chat.voiceMode")}</span><span className="block text-[13.5px] text-muted">{t("chat.voiceModeSub")}</span></span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
