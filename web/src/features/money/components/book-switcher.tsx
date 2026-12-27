"use client";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { Field, Select } from "@/components/care/fields";
import { inBook, type Book } from "../domain/book";

/** Picks whose books are open. Shows only when there is more than one to pick from. */
export function BookSwitcher({ books, current, path }: { books: Book[]; current: string; path: string }) {
  const router = useRouter();
  const id = useId();
  if (books.length < 2) return null;
  return (
    <Field label="Books" htmlFor={id} className="mb-4 max-w-sm">
      <Select id={id} value={current} onChange={(e) => { const b = books.find((x) => x.key === e.target.value); if (b) router.push(inBook(path, b)); }}>
        {books.map((b) => <option key={b.key} value={b.key}>{b.shareId ? `${b.name} (you can look)` : b.name}</option>)}
      </Select>
    </Field>
  );
}
