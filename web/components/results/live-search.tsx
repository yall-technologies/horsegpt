"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/button";

// One search box that updates the results as you type (and still works as a plain form without scripts).
export function LiveSearch({ name = "q", value, label, placeholder, min = 2, extra }: {
  name?: string; value: string; label: string; placeholder?: string; min?: number; extra?: Record<string, string>;
}) {
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState(value);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (q.trim() === value.trim()) return; // nothing new typed (also covers the first render)
    const t = setTimeout(() => {
      const sp = new URLSearchParams(extra);
      if (q.trim() && q.trim().length >= min) sp.set(name, q.trim());
      start(() => router.replace(`${path}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
    }, 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const id = `ls-${name}`;
  return (
    <form method="get" role="search" className="grid gap-1.5" onSubmit={(e) => {
      e.preventDefault();
      const sp = new URLSearchParams(extra);
      if (q.trim()) sp.set(name, q.trim());
      start(() => router.replace(`${path}?${sp}`, { scroll: false }));
    }}>
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label htmlFor={id} className="font-semibold">{label}</label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Icon name="search" size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input id={id} name={name} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
            autoComplete="off" spellCheck={false} className="input min-h-14 w-full pl-11 text-[16.5px] md:min-h-12 md:text-base" />
        </div>
        <button type="submit" className={buttonClass("primary", "md")}>Search</button>
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-[14px] text-muted">{pending ? "Searching…" : ""}</p>
    </form>
  );
}
