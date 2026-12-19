"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TYPE_PAUSE_MS } from "../config/caps";

const MIN_LETTERS = 2;

// SO-15: results update as you type (after a short pause); Enter or Search still works without script.
export function PeopleSearchBox({ q }: { q: string }) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const v = value.trim();
    if (v.length > 0 && v.length < MIN_LETTERS) return;
    const t = setTimeout(() => router.replace(v ? `/people?q=${encodeURIComponent(v)}` : "/people", { scroll: false }), TYPE_PAUSE_MS);
    return () => clearTimeout(t);
  }, [value, router]);
  return (
    <form role="search" action="/people" className="mb-3 flex gap-2">
      <label htmlFor="people-q" className="sr-only">Name to search</label>
      <input id="people-q" name="q" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Name, @handle, farm or business" autoComplete="off"
        className="min-h-12 min-w-0 flex-1 rounded-[12px] border border-line bg-card px-4 text-[16px]" />
      <button className="min-h-12 rounded-[12px] bg-ink px-5 font-semibold text-white">Search</button>
    </form>
  );
}
