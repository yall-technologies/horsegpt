// The few calls this function makes to its own project's file storage.

const PAGE = 1000;
const LINK_SECONDS = 3600;

export type File = { name: string; size: number };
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
    if (!res.ok) throw new Error(`storage ${method}: ${res.status}`);
    return res.json();
  };
  return {
    async list(folder) {
      const files: File[] = [];
      for (;;) {
        const page = await call("POST", `/object/list/${bucket}`, {
          prefix: folder, limit: PAGE, offset: files.length, sortBy: { column: "name", order: "asc" },
        }) as { name: string; metadata: { size?: number } | null }[];
        files.push(...page.map((f) => ({ name: f.name, size: f.metadata?.size ?? 0 })));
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
