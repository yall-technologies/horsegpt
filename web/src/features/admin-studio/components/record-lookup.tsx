import Link from "next/link";
import { EmptyState, ErrorState } from "@core/ui";
import { findNodes, readNodeLinks, type NodeRow } from "../server/read-nodes";

const words = (v: string | null) => (v ?? "").replace(/^horsegpt\./, "").replaceAll("_", " ");
const title = (label: string | null, kind: string | null, table: string | null) => label || words(kind) || words(table) || "Record";
const lookupHref = (uuid: string) => `?node=${uuid}#lookup`;

/** Find any record by name, table or UUID, then follow its links from record to record. */
export async function RecordLookup({ query }: { query: string }) {
  const found = query ? await findNodes(query) : null;
  const only = found?.rows.length === 1 ? found.rows[0] : null;
  return (
    <section id="lookup" aria-labelledby="lookup-title">
      <h2 id="lookup-title">Follow a record</h2>
      <form className="mt-3 flex flex-wrap items-end gap-3" action="#lookup">
        <label className="grid min-w-0 flex-1 gap-1">Name, table or UUID
          <input className="input min-h-12" type="search" name="node" defaultValue={query} />
        </label>
        <button className="btn btn-secondary min-h-12" type="submit">Look up</button>
      </form>
      {found?.state === "missing" ? <EmptyState icon="clock" title="Look-up isn't switched on yet" body="It starts with the next database update." />
        : found && found.state !== "ok" ? <ErrorState title="The look-up didn't load" body="Reload the page to try again." />
          : found && found.rows.length === 0 ? <p role="status" className="mt-4 text-muted">No record matches that.</p>
            : only ? <NodeLinks node={only} />
              : found ? (
                <ul className="mt-4 grid grid-cols-1 gap-2">
                  {found.rows.map((n) => (
                    <li key={n.thing_uuid}>
                      <Link className="block min-h-12 rounded-[12px] border border-line p-3" href={lookupHref(n.thing_uuid)}>
                        <span className="font-semibold long-text">{title(n.label, n.kind, n.home_table)}</span>
                        <span className="block text-[15px] text-muted">{words(n.home_table)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
    </section>
  );
}

async function NodeLinks({ node }: { node: NodeRow }) {
  const links = await readNodeLinks(node.thing_uuid);
  return (
    <div className="mt-4 rounded-[12px] border border-line p-4">
      <p className="font-semibold long-text">{title(node.label, node.kind, node.home_table)}</p>
      <p className="text-[15px] text-muted">{words(node.home_table)} · {words(node.entity_type)}</p>
      <p className="break-all text-[15px] text-muted">{node.thing_uuid}</p>
      {links.state !== "ok" ? <ErrorState title="Its links didn't load" body="Reload the page to try again." />
        : links.rows.length === 0 ? <p className="mt-3 text-muted">Nothing is linked to it yet.</p>
          : (
            <ul className="mt-3 grid grid-cols-1 gap-2">
              {links.rows.map((l) => (
                <li key={l.edge_uuid} className="text-[15px]">
                  {words(l.relation)}{" "}
                  {l.other_uuid
                    ? <Link className="long-text inline-block py-2 font-semibold underline" href={lookupHref(l.other_uuid)}>{title(l.other_label, l.other_kind, l.other_table)}</Link>
                    : "a record that is gone"}
                  <span className="text-muted"> · {words(l.other_table)}{l.active ? "" : " · ended"}</span>
                </li>
              ))}
            </ul>
          )}
    </div>
  );
}
