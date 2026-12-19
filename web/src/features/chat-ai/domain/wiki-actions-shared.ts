

export const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);

export const back = (f: FormData) => { const p = String(f.get("back") ?? ""); return /^\/wiki\/[a-z]+\/[^?#]+$/.test(p) ? p : "/wiki"; };
