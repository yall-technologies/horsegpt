// Text lengths the database itself checks (20261226090700). Rules an admin changes are system_settings rows.
export const ICON = { mark: 20, hero: 24 } as const;
export const FIELD = { circle: 80, code: 20, title: 160, body: 2000, url: 500, app: 80, use: 1000, note: 500 } as const;
export const LIST = { circles: 200, shared: 200, finds: 100, asks: 50, keys: 50, waiting: 200, tools: 100 } as const;
export const CIRCLE_LEAST = 2;
export const ASKED = { asked: "Waiting for an answer", yes: "Yes, you can make your key", no: "Turned down", made: "Key made" } as const;
