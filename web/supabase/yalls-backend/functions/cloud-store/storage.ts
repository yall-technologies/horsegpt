// The few calls this function makes to its own project's file storage.

const PAGE = 1000;
const LINK_SECONDS = 3600;
const SAID_NO = { from: 400, to: 500, tooBusy: 429 } as const;

/** The storage understood and refused, such as a file that is already there. Asking again gives the same answer. */
export class StorageSaidNo extends Error {}

export type File = { name: string; size: number; saved: string }; // saved: the storage's own time
export type Storage = {
  list(folder: string): Promise<File[]>;
  uploadLink(path: string, replace: boolean): Promise<string>;
  downloadLink(path: string): Promise<string>;
  remove(paths: string[]): Promise<void>;
};

export function storage(url: string, key: string, bucket: string): Storage {
  const base = `${url}/storage/v1`;
  const call = async (method: string, path: string, body: unknown, more: Record<string, string> = {}): Promise<unknown> => {
    const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", ...more };
    const res = await fetch(`${base}${path}`, { method, headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const no = res.status >= SAID_NO.from && res.status < SAID_NO.to && res.status !== SAID_NO.tooBusy;
      const why = await res.json().catch(() => null) as { error?: string } | null;
      throw new (no ? StorageSaidNo : Error)(`storage ${method}: ${res.status} ${why?.error ?? ""}`.trim());
    }
    return res.json();
  };
  return {
    async list(folder) {
      const files: File[] = [];
      for (;;) {
        const page = await call("POST", `/object/list/${bucket}`, {
          prefix: folder, limit: PAGE, offset: files.length, sortBy: { column: "name", order: "asc" },
        }) as { name: string; created_at: string; metadata: { size?: number } | null }[];
        files.push(...page.map((f) => ({ name: f.name, size: f.metadata?.size ?? 0, saved: f.created_at })));
        if (page.length < PAGE) return files;
      }
    },
    async uploadLink(path, replace) {
      const made = await call("POST", `/object/upload/sign/${bucket}/${path}`, {}, { "x-upsert": String(replace) });
      return (made as { url: string }).url;
    },
    async downloadLink(path) {
      const made = await call("POST", `/object/sign/${bucket}/${path}`, { expiresIn: LINK_SECONDS });
      return (made as { signedURL: string }).signedURL;
    },
    async remove(paths) {
      if (paths.length > 0) await call("DELETE", `/object/${bucket}`, { prefixes: paths });
    },
  };
}
