import type { Answer, FilePlace, SignedFile } from "./types.ts";

const NOT_A_KEY = "Save the file's own key, not a web address.";

/** True for a file's own key. False for a full address ("https://...", "//host/..."), which would tie the file to one service. */
export const isFileKey = (key: string): boolean => key !== "" && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(key);

const refused = { data: null, error: { message: NOT_A_KEY } } as const;

/** Keeps full addresses out of every provider: they are refused before the service is asked. */
export function keysOnly(place: FilePlace): FilePlace {
  const one = <T>(keys: string[], ask: () => Promise<Answer<T>>): Promise<Answer<T>> => (keys.every(isFileKey) ? ask() : Promise.resolve(refused));
  return {
    upload: (key, body, options) => one([key], () => place.upload(key, body, options)),
    uploadWithProgress: async (key, body, options) => (isFileKey(key) ? place.uploadWithProgress(key, body, options) : "failed"),
    download: (key) => one([key], () => place.download(key)),
    createSignedUrl: (key, seconds) => one([key], () => place.createSignedUrl(key, seconds)),
    createSignedUrls: (keys, seconds) => signSome(place, keys, seconds),
    copy: (from, to) => one([from, to], () => place.copy(from, to)),
    remove: (keys) => one(keys, () => place.remove(keys)),
    list: (folder, options) => place.list(folder, options),
  };
}

/** One bad key in a list must not cost the others their pictures. */
async function signSome(place: FilePlace, keys: string[], seconds: number): Promise<Answer<SignedFile[]>> {
  const good = keys.filter(isFileKey);
  if (good.length === keys.length) return place.createSignedUrls(keys, seconds);
  const signed = good.length ? await place.createSignedUrls(good, seconds) : { data: [], error: null };
  if (signed.error) return signed;
  const next = signed.data[Symbol.iterator]();
  const bad = (path: string): SignedFile => ({ path, signedUrl: null, error: NOT_A_KEY });
  return { data: keys.map((key) => (isFileKey(key) ? next.next().value ?? bad(key) : bad(key))), error: null };
}
