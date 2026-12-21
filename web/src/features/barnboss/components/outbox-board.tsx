"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";
import { syncOutboxAction } from "../actions/sync-outbox";
import { saveFreeTextAction } from "../actions/save-free-text";

const DB_NAME = "barnboss-outbox";
const STORE = "jobs";

export function OutboxBoard() {
  const [note, setNote] = useState("Outbox idle");
  const [lang, setLang] = useState<"en" | "es">("en");
  async function queueFeed() {
    const id = crypto.randomUUID();
    let synced = false;
    const open = indexedDB.open(DB_NAME);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: "id" }); };
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ id, kind: "feed", at: Date.now() });
      if (!synced) setNote(lang === "es" ? "Guardado sin señal" : "Saved offline");
    };
    try {
      const res = await syncOutboxAction(id, "feed");
      if (res?.ok) {
        synced = true;
        setNote(lang === "es" ? "Sincronizado" : "Synced to the barn book");
      } else {
        setNote(lang === "es" ? "Guardado sin señal" : "Saved offline");
      }
    } catch {
      setNote(lang === "es" ? "Guardado sin señal" : "Saved offline");
    }
  }
  return (
    <div className="grid gap-3">
      <Card>
        <p>{lang === "es" ? "Tablero de alimento" : "Feed board"}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => setLang("en")}>English</Button>
          <Button type="button" onClick={() => setLang("es")}>Español</Button>
          <Button type="button" variant="primary" onClick={() => void queueFeed()}>
            {lang === "es" ? "Anotar alimento" : "Log feed"}
          </Button>
        </div>
        <p role="status">{note}</p>
      </Card>
      <Card>
        <form action={saveFreeTextAction} className="grid gap-2">
          <p>{lang === "es" ? "Escribe alimento, raza, disciplina o meta con tus palabras. BarnBoss lo pasa a la lista del establo." : "Type a feed, breed, discipline or goal in your own words. BarnBoss maps it to the barn list."}</p>
          <input className="input min-h-12" name="raw" />
          <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
            {lang === "es" ? "Guardar" : "Save words"}
          </button>
        </form>
      </Card>
    </div>
  );
}
