import { Rows } from "@core/desk/bits";
import type { ImportRow } from "../domain/read-rows";

const PREVIEW_ROWS = 5;

export const ImportPreview = ({ rows }: { rows: ImportRow[] }) => (
  <div className="grid gap-2">
    <p className="font-semibold">Rows found: {rows.length.toLocaleString("en-US")}. Check that the first few look right.</p>
    <Rows label="First rows">
      {rows.slice(0, PREVIEW_ROWS).map((r, i) => (
        <li key={i} className="grid gap-1 p-4">
          <p className="font-semibold long-text">{r.name || "No name"}</p>
          <p className="long-text">{[r.phone, r.email].filter(Boolean).join(", ") || "No phone or email"}</p>
          {(r.tag || r.about) && <p className="text-[14.5px] text-muted long-text">{[r.tag && `Tag: ${r.tag}`, r.about].filter(Boolean).join(". ")}</p>}
        </li>
      ))}
    </Rows>
  </div>
);
