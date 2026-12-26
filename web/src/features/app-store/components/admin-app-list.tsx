"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import type { AdminAppRow } from "../domain/admin-types";
import { AdminAppOrder } from "./admin-app-order";
import { AdminAppLine } from "./admin-app-row";

export function AdminAppList({ apps }: { apps: AdminAppRow[] }) {
  const [words, setWords] = useState("");
  const [ordering, setOrdering] = useState(false);
  const q = words.trim().toLowerCase();
  const found = apps.filter((a) => !q || a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q));
  return (
    <div className="grid grid-cols-1 gap-4">
      <Button className="justify-self-start" aria-pressed={ordering} onClick={() => setOrdering((on) => !on)}>
        {ordering ? "Done changing the order" : "Change the order"}
      </Button>
      {ordering ? <AdminAppOrder apps={apps} /> : (
        <>
          <label className="field">
            <span className="label">Find an app by name or kind</span>
            <input type="search" className="input" value={words} onChange={(e) => setWords(e.target.value)} />
          </label>
          {found.length === 0 ? <p role="status" className="py-4 text-muted">No app matches that. Try another word.</p>
            : <ul className="grid gap-2">{found.map((a) => <AdminAppLine key={a.app_key} app={a} />)}</ul>}
        </>
      )}
    </div>
  );
}
