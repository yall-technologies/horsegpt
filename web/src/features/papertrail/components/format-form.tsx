"use client";
import { useState } from "react";
import { saveFormatAction } from "../actions/save-format";

export function FormatForm() {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await saveFormatAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Report format saved.");
      } else {
        setStatus(res?.error || "Could not save report format.");
      }
    } catch {
      setStatus("Could not save report format.");
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(e.currentTarget);
      }}
      className="mt-3 grid gap-2"
    >
      <label className="grid gap-1">
        Code key
        <input className="input min-h-12" name="code" required />
      </label>
      <label className="grid gap-1">
        Label
        <input className="input min-h-12" name="label" required />
      </label>
      <label className="grid gap-1">
        Field keys (comma-separated)
        <input className="input min-h-12" name="keys" placeholder="registered_name, reg_no, sire, dam" />
      </label>
      <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
        Save format
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}
