"use client";
import { useState } from "react";
import { Button } from "@core/ui";

export function KnowledgeUploadForm() {
  const [note, setNote] = useState<string | null>(null);
  async function onSubmit(form: FormData) {
    const res = await fetch("/api/knowledge", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: String(form.get("title") ?? ""),
        body: String(form.get("body") ?? ""),
        visibility: String(form.get("visibility") ?? "private"),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setNote(res.ok ? "Notebook saved." : (data.error ?? "Upload failed."));
  }
  return (
    <form className="mb-6 grid gap-2" action={(form) => { void onSubmit(form); }}>
      <label className="grid gap-1">Title<input className="input min-h-12" name="title" required /></label>
      <label className="grid gap-1">Rule or policy text<textarea className="input" name="body" required /></label>
      <label className="grid gap-1">Visibility
        <select className="input min-h-12" name="visibility" defaultValue="private">
          <option value="private">Private business notebook</option>
          <option value="public">Public rulebook</option>
        </select>
      </label>
      <Button type="submit">Upload notebook</Button>
      {note && <p role="status">{note}</p>}
    </form>
  );
}
