"use client";
import { Photo } from "@core/ui/photo";
import { ActionSheet } from "./action-sheet";
import type { StickerPack } from "../services/sticker-packs";
import type { useUploader } from "./use-uploader";

// Stickers from the Admin-run packs, in a fold-out sheet. One tap sends.
export function StickerPicker({ up, packs }: { up: ReturnType<typeof useUploader>; packs: StickerPack[] }) {
  if (packs.every((p) => p.items.length === 0)) return null;
  return (
    <ActionSheet label="Stickers" summary={<span>Stickers</span>} className="btn btn-secondary min-h-12 list-none [&::-webkit-details-marker]:hidden">
      <div className="absolute bottom-full z-20 mb-1 grid max-h-[60vh] w-[min(22rem,90vw)] gap-3 overflow-y-auto rounded-[16px] border border-line bg-card p-3 shadow-lg">
        {packs.map((p) => p.items.length > 0 && (
          <section key={p.id} className="grid gap-2" aria-label={p.name}>
            <h3 className="text-[14.5px] font-semibold">{p.name}</h3>
            <div className="grid grid-cols-4 gap-2">
              {p.items.map((s) => s.url && (
                <button key={s.id} type="button" disabled={up.busy} aria-label={`Send sticker ${s.label}`} className="min-h-16 rounded-[12px] hover:bg-soft"
                  onClick={() => void up.run(async () => [{ kind: "sticker", path: s.path, sticker: s.id, name: s.label }])}>
                  <Photo src={s.url} alt="" className="h-16 w-16 object-contain" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </ActionSheet>
  );
}
