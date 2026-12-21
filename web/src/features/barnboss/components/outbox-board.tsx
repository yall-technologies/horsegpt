"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";

const DB_NAME = "barnboss-outbox";
const STORE = "jobs";

export function OutboxBoard() {
  const [note, setNote] = useState("Outbox idle");
  const [lang, setLang] = useState<"en" | "es">("en");
  async function queueFeed() {
    const open = indexedDB.open(DB_NAME);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: "id" }); };
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ id: crypto.randomUUID(), kind: "feed", at: Date.now() });
      setNote(lang === "es" ? "Guardado sin señal" : "Saved offline");
    };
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
      <Card>{lang === "es" ? "Escribe alimento, raza, disciplina o meta con tus palabras. BarnBoss lo pasa a la lista del establo." : "Type a feed, breed, discipline or goal in your own words. BarnBoss maps it to the barn list."}</Card>
    </div>
  );
}
