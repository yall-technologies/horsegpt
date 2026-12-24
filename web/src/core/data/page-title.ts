import "server-only";
import type { Metadata } from "next";

type Values = Record<string, string | string[] | undefined>;
type Address<P> = { params: Promise<P>; searchParams: Promise<Values> };

/** A page's browser title from the record it shows, so tabs, history and shared links say which one. Falls back to the kind of page. */
export function pageTitle<P>(kind: string, name: (params: P, search: Values) => Promise<string | null | undefined>) {
  return async ({ params, searchParams }: Address<P>): Promise<Metadata> => {
    const found = await Promise.all([params, searchParams]).then(([p, s]) => name(p, s)).catch(() => null);
    return { title: found?.trim() || kind };
  };
}
