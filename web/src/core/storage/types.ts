// Where members' files live. The app talks to this interface only, so moving files to another service means writing one
// more provider and changing one setting. Rules every provider keeps:
//  1. The database saves a file's own key ("<member>/horses/a.jpg"), never a full web address.
//  2. There is no public address. A file is opened with a signed link that stops working after the seconds asked for.
//  3. The person asking is checked on every call: someone who may not see a file gets an error, never the file.

export type FileProblem = { message: string };
export type Answer<T> = { data: T; error: null } | { data: null; error: FileProblem };
export type SignedFile = { path: string | null; signedUrl: string | null; error: string | null };
export type SendOptions = { contentType?: string; upsert?: boolean };
export type FileBody = Blob | ArrayBuffer | Uint8Array;

/** Why a big file sent with progress didn't arrive. */
export type SendTrouble = "signed_out" | "too_big" | "no_place" | "stopped" | "failed";
export type ProgressOptions = { contentType: string; onProgress: (share: number) => void; signal?: AbortSignal };

/** One private place for files, such as "photos" or "records". */
export type FilePlace = {
  upload(key: string, body: FileBody, options?: SendOptions): Promise<Answer<{ path: string }>>;
  /** For big files sent from a phone or laptop. Reports how much has gone, 0 to 1. Answers null when it arrived. */
  uploadWithProgress(key: string, body: Blob, options: ProgressOptions): Promise<SendTrouble | null>;
  download(key: string): Promise<Answer<Blob>>;
  createSignedUrl(key: string, seconds: number): Promise<Answer<{ signedUrl: string }>>;
  /** One answer for each key, in the order asked. */
  createSignedUrls(keys: string[], seconds: number): Promise<Answer<SignedFile[]>>;
  copy(from: string, to: string): Promise<Answer<{ path: string }>>;
  remove(keys: string[]): Promise<Answer<{ name: string }[]>>;
  list(folder: string, options?: { limit?: number }): Promise<Answer<{ name: string; created_at?: string | null }[]>>;
};

export type FileStore = {
  from(place: string): FilePlace;
  /** True when the service answers. For the health page. */
  working(): Promise<boolean>;
};

/** `Client` is the signed-in connection the provider checks the person with. */
export type StorageProvider<Client> = { name: string; open(client: Client): FileStore };
