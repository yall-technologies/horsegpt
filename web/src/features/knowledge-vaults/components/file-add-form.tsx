"use client";
import { QuickForm, type Told } from "@features/learn";
import { addFile } from "../actions/vaults";

const BYTES_PER_MB = 1_048_576, TITLE_MAX = 200;

/** The size is checked on the phone first, so a big file is never sent only to be refused. */
export function FileAddForm({ vaultId, maxMb, who }: { vaultId: string; maxMb: number; who: string }) {
  async function checked(prev: Told, form: FormData): Promise<Told> {
    const file = form.get("file");
    if (file instanceof File && file.size > maxMb * BYTES_PER_MB) return { error: `That file is over ${maxMb} MB. Pick a smaller one, or add it by its web address.` };
    return addFile(prev, form);
  }
  return (
    <QuickForm action={checked} hidden={{ vault_id: vaultId }} label="Add the file" busyLabel="Reading the file…" variant="secondary">
      <div className="field">
        <label htmlFor="doc-file">PDF or text file</label>
        <input id="doc-file" name="file" type="file" accept=".pdf,.txt,application/pdf,text/plain" required className="input py-3" aria-describedby="doc-file-hint" />
        <p id="doc-file-hint" className="hint">Up to {maxMb} MB. {who}</p>
      </div>
      <div className="field">
        <label htmlFor="doc-file-title">Name (optional)</label>
        <input id="doc-file-title" name="title" className="input" maxLength={TITLE_MAX} />
      </div>
    </QuickForm>
  );
}
