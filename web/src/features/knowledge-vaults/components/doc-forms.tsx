import type { ReactNode } from "react";
import { QuickForm } from "@features/learn";
import { addAddress, addPasted } from "../actions/vaults";
import { vaultLimits, type Vault } from "../data/vaults";
import { whoCanSee } from "../domain/vault-words";
import { FileAddForm } from "./file-add-form";

// A server action can carry only a few megabytes, whatever the Settings limit for a file is.
const SENDABLE_MB = 4, TITLE_MIN = 2, TITLE_MAX = 200, LINK_MAX = 497;

function Way({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">{label}</summary>
      <div className="grid gap-3 border-t border-line p-4">{children}</div>
    </details>
  );
}

/** The three ways to put a document in your own vault. */
export async function DocForms({ vault }: { vault: Vault }) {
  const limits = await vaultLimits();
  if (!limits) return <p className="text-muted">Adding documents isn&rsquo;t working right now. Try again soon.</p>;
  const who = `${whoCanSee(vault.visibility, vault.team_name)} Only add what you are allowed to share.`;
  return (
    <div className="grid gap-2">
      <Way label="Paste text">
        <QuickForm action={addPasted} hidden={{ vault_id: vault.id }} label="Add the text" busyLabel="Adding…" variant="secondary">
          <div className="field">
            <label htmlFor="doc-paste-title">Name</label>
            <input id="doc-paste-title" name="title" className="input" required minLength={TITLE_MIN} maxLength={TITLE_MAX} />
          </div>
          <div className="field">
            <label htmlFor="doc-paste-body">Text</label>
            <textarea id="doc-paste-body" name="body" rows={8} required maxLength={limits.vault_doc_letters} className="input resize-y py-3" aria-describedby="doc-paste-hint" />
            <p id="doc-paste-hint" className="hint">{who}</p>
          </div>
        </QuickForm>
      </Way>
      <Way label="Pick a file">
        <FileAddForm vaultId={vault.id} maxMb={Math.min(limits.knowledge_book_megabytes, SENDABLE_MB)} who={who} />
      </Way>
      <Way label="Add a PDF from the web">
        <QuickForm action={addAddress} hidden={{ vault_id: vault.id }} label="Add the PDF" busyLabel="Reading the PDF…" variant="secondary">
          <div className="field">
            <label htmlFor="doc-url">Web address of the PDF</label>
            <input id="doc-url" name="url" type="url" inputMode="url" required maxLength={LINK_MAX} placeholder="https://" className="input" aria-describedby="doc-url-hint" />
            <p id="doc-url-hint" className="hint">Up to {limits.knowledge_book_megabytes} MB. People who can open the vault also see this link. {who}</p>
          </div>
          <div className="field">
            <label htmlFor="doc-url-title">Name (optional)</label>
            <input id="doc-url-title" name="title" className="input" maxLength={TITLE_MAX} />
          </div>
        </QuickForm>
      </Way>
    </div>
  );
}
