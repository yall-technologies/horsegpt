"use client";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import type { FileInfo } from "../../domain/extract-core";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { BYTES_PER_KB, BYTES_PER_MB } from "@core/config/units";

export function sizeLabel(n: number) {
  if (n >= BYTES_PER_MB) return `${(n / BYTES_PER_MB).toFixed(1)} MB`;
  if (n >= BYTES_PER_KB) return `${Math.round(n / BYTES_PER_KB)} KB`;
  return `${n} bytes`;
}
const KIND: Record<FileInfo["kind"], string> = { photo: "Photo", pdf: "PDF", video: "Video", sheet: "Spreadsheet", other: "File" };

// One added file: a picture of it when the browser can show one, its name, kind and size or pages.
export function FileCard({ info, file, status, onRemove, compact }: {
  info: FileInfo; file?: File; status?: string | null; onRemove?: () => void; compact?: boolean;
}) {
  const url = useMemo(() => (file && info.kind === "photo" ? URL.createObjectURL(file) : null), [file, info.kind]);
  const [broken, setBroken] = useState(false);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const sub = [KIND[info.kind], info.pages ? `${info.pages} ${info.pages === 1 ? "page" : "pages"}` : sizeLabel(info.size)].join(" · ");
  return (
    <div className={cx("flex min-w-0 items-center gap-3 rounded-[16px] border border-line bg-card p-2 pr-3", compact ? "max-w-[300px]" : "w-full md:w-auto md:max-w-[340px]")}>
      {url && !broken ? (
        <Image src={url} alt="" width={96} height={60} unoptimized onError={() => setBroken(true)}
          className={cx("shrink-0 rounded-[10px] object-cover", compact ? "h-12 w-16" : "h-[60px] w-24")} />
      ) : (
        <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-[10px] bg-soft text-teal-dark", compact ? "h-12 w-12" : "h-[60px] w-[60px]")}>
          <Icon name={info.kind === "video" ? "video" : info.kind === "photo" ? "photo" : "doc"} size={24} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold" title={info.name}>{info.name}</span>
        <span className="block text-[14.5px] text-muted">{status ?? sub}</span>
      </span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${info.name}`}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink">
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
