"use client";
import { useEffect, useState } from "react";
import { Button, Card } from "@core/ui";
import { syncOutboxAction } from "../actions/sync-outbox";
import { saveFreeTextAction } from "../actions/save-free-text";

const DB_NAME = "barnboss-outbox";
const STORE = "jobs";

type OutboxJob = { id: string; kind: string; at: number };

function openOutbox(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putJob(job: OutboxJob) {
  const db = await openOutbox();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(job);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function deleteJob(id: string) {
  const db = await openOutbox();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function readPendingJobs(): Promise<OutboxJob[]> {
  const db = await openOutbox();
  const rows = await new Promise<OutboxJob[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result ?? []) as OutboxJob[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows;
}

export function OutboxBoard() {
  const [note, setNote] = useState("Outbox idle");
  const [lang, setLang] = useState<"en" | "es">("en");

  async function flushPending(activeLang: "en" | "es") {
    try {
      const pending = await readPendingJobs();
      if (!pending.length) return;
      let flushed = false;
      for (const job of pending) {
        const res = await syncOutboxAction(job.id, job.kind);
        if (res?.ok) {
          await deleteJob(job.id);
          flushed = true;
        }
      }
      if (flushed) {
        setNote(activeLang === "es" ? "Sincronizado" : "Synced to the barn book");
      }
    } catch {
      // Keep pending jobs in IndexedDB until the connection returns.
    }
  }

  useEffect(() => {
    void flushPending(lang);
    const onOnline = () => {
      void flushPending(lang);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [lang]);

  async function queueFeed() {
    const id = crypto.randomUUID();
    const job: OutboxJob = { id, kind: "feed", at: Date.now() };
    try {
      await putJob(job);
    } catch {
      // Proceed to direct sync even if IndexedDB is unavailable.
    }
    try {
      const res = await syncOutboxAction(id, "feed");
      if (res?.ok) {
        try {
          await deleteJob(id);
        } catch {
          // Ignore cleanup errors once server sync succeeded.
        }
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
