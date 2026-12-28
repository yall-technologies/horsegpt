"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Select } from "@/components/care/fields";

const YEAR_SECONDS = 31_536_000;

const keep = (id: string) => { document.cookie = `barn=${id}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`; };

/** Shown to people on more than one barn. The pick is kept, so every barn screen opens on the same barn. */
export function BarnPicker({ barns, current }: { barns: readonly { id: string; name: string }[]; current: string }) {
  const router = useRouter();
  const path = usePathname();
  // A link that names a barn counts as picking it, so the next barn screen opens on the same one.
  useEffect(() => {
    if (current && new URLSearchParams(window.location.search).get("barn") === current) keep(current);
  }, [current]);
  if (barns.length < 2) return null;
  const pick = (id: string) => {
    keep(id);
    const view = new URLSearchParams(window.location.search).get("view");
    router.replace(view ? `${path}?view=${encodeURIComponent(view)}` : path);
    router.refresh();
  };
  return (
    <label className="mb-4 flex max-w-sm items-center gap-3 font-semibold">Barn
      <Select value={current} onChange={(e) => pick(e.target.value)} className="flex-1">{barns.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
    </label>
  );
}
