import Link from "next/link";
import { normName } from "@/lib/breeding/inbreeding";
import { pathLabel, type Ancestor } from "@/lib/registry";
import { generation, namedPage } from "../domain/pedigree";

type Props = { byPath: Map<string, Ancestor>; links: Map<string, string>; shared: Set<string>; depth: number; named: boolean };
const OPEN_FIRST = 2;

function Name({ path, byPath, links, shared, named }: Omit<Props, "depth"> & { path: string }) {
  const a = byPath.get(path);
  if (!a?.ancestor_name) return <span className="text-muted">Not on file</span>;
  return (
    <>
      <Link href={links.get(path) ?? namedPage(a.ancestor_name, named)} className="inline-flex min-h-11 items-center font-semibold text-ink underline-offset-2 long-text">{a.ancestor_name}</Link>
      {a.ancestor_foaled && <span className="text-[14px] text-muted tabular-nums"> {a.ancestor_foaled}</span>}
      {shared.has(normName(a.ancestor_name)) && <span className="ml-1 rounded-[6px] bg-gold-soft px-1.5 text-[14px] font-semibold">both sides</span>}
    </>
  );
}

/** Phone: each ancestor opens to its own parents. */
function Branch({ path, ...p }: Props & { path: string }) {
  const line = <><span className="block text-[13px] font-bold uppercase tracking-[.05em] text-muted">{pathLabel(path)}</span><Name path={path} {...p} /></>;
  const more = path.length < p.depth && [...p.byPath.keys()].some((k) => k.length > path.length && k.startsWith(path));
  if (!more) return <li className="py-1">{line}</li>;
  return (
    <li className="py-1">
      {line}
      <details open={path.length < OPEN_FIRST}>
        <summary className="flex min-h-11 cursor-pointer items-center text-[15px] text-teal" aria-label={`Parents of ${p.byPath.get(path)?.ancestor_name ?? pathLabel(path)}`}>Parents</summary>
        <ul className="border-l-[3px] border-line pl-4"><Branch path={`${path}S`} {...p} /><Branch path={`${path}D`} {...p} /></ul>
      </details>
    </li>
  );
}

/** The whole tree. Laptop and paper: one column for each generation. Phone: open one branch at a time. */
export function AncestorTree(props: Props) {
  const { depth } = props;
  const rows = 2 ** depth;
  return (
    <>
      <ul className="rounded-[16px] border border-line bg-card px-4 py-2 md:hidden print:hidden" data-testid="tree-phone"><Branch path="S" {...props} /><Branch path="D" {...props} /></ul>
      <div className="hidden overflow-x-auto md:block print:block" role="group" aria-label={`Pedigree, ${depth} generations`} tabIndex={0} data-testid="tree-wide">
        <div className="grid gap-x-3" style={{ gridTemplateColumns: `repeat(${depth}, minmax(150px, 1fr))`, gridTemplateRows: `repeat(${rows}, auto)` }}>
          {Array.from({ length: depth }, (_, i) => i + 1).flatMap((n) => generation(n).map((path, i) => {
            const span = rows / 2 ** n;
            return (
              <div key={path} className="flex items-center py-[2px]" style={{ gridColumn: n, gridRow: `${i * span + 1} / span ${span}` }}>
                <div className="w-full rounded-[10px] border border-line bg-card px-2.5 py-1 text-[14px] leading-tight"><span className="sr-only">{pathLabel(path)}: </span><Name path={path} {...props} /></div>
              </div>
            );
          }))}
        </div>
      </div>
    </>
  );
}
