import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { listSettings } from "../services/list-settings";
import { groupSettings } from "../domain/group-settings";
import { PromptsEditor } from "./prompts-editor";
import { SettingsGroup } from "./settings-group";
import { FlagsEditor } from "./flags-editor";

export const settingsMetadata: Metadata = { title: "Settings" };

/** Admin Settings: every limit and setting the app runs on, changed here instead of in code. Plan limits live on Plans. */
export async function SettingsPage() {
  const { rows, error } = await listSettings();
  return (
    <>
      <PageHeader title="Settings" sub="Limits and settings the app runs on. Tap a group to open it. A change works right away, is checked against its allowed range, and is saved in the audit log." />
      {error && <p role="alert" className="error-box">{error}</p>}
      {groupSettings(rows).map(([category, list]) => <SettingsGroup key={category} title={category} rows={list} />)}
      <p className="text-[15px] text-muted">Each plan&apos;s questions a day, AI limits and storage are on the <Link href="/admin/plans">Plans</Link> tab.</p>
      <PromptsEditor />
      <FlagsEditor />
    </>
  );
}
