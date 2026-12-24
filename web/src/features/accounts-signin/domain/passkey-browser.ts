// Small helpers the Face ID screens run on the phone.
export const PASSKEY_ALGORITHM_IDS = [-7, -257] as const;

export const toUrl64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const fromUrl64 = (v: string) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const DEVICES = [["iPhone", "iPhone"], ["iPad", "iPad"], ["Android", "Android phone"], ["Macintosh", "Mac"], ["Windows", "Windows computer"]] as const;
export const deviceName = (agent: string) => DEVICES.find(([mark]) => agent.includes(mark))?.[1] ?? "This device";
