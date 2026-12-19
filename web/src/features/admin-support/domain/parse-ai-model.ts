/** Reads one model id, typed by hand or picked from the fetched list. Same rule the database checks. */
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;

export function parseAiModel(raw: string | null): string | { error: string } {
  const id = (raw ?? "").trim();
  return MODEL_ID.test(id) ? id : { error: "A model id is letters, digits and . _ : / - (up to 120), like gemma4:31b." };
}
