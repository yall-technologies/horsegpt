"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@core/ui";
import { syncOutboxAction } from "../actions/sync-outbox";
import { saveFreeTextAction } from "../actions/save-free-text";

const DB_NAME = "barnboss-outbox";
const STORE = "jobs";

type OutboxJob = { id: string; note: string; at: number };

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
  const [note, setNote] = useState("");
  const [vocabStatus, setVocabStatus] = useState("");
  const [feedNote, setFeedNote] = useState("");
  const [lang, setLang] = useState<"en" | "es">("en");
  const langRef = useRef<"en" | "es">("en");
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    async function flushPending() {
      try {
        const pending = await readPendingJobs();
        if (cancelled || !pending.length) return;
        let flushed = false;
        let lastError = "";
        for (const job of pending) {
          const payload = job.note || (job as unknown as { kind?: string }).kind || "feed";
          const res = await syncOutboxAction(job.id, payload);
          if (cancelled) return;
          if (res?.ok) {
            await deleteJob(job.id);
            flushed = true;
          } else if (res?.error) {
            lastError = res.error;
          }
        }
        if (cancelled) return;
        if (flushed) {
          setNote(langRef.current === "es" ? "Sincronizado" : "Synced to the barn book");
        } else if (lastError) {
          setNote(lastError);
        }
      } catch {
        // Keep pending jobs in IndexedDB until the connection returns.
      }
    }
    const timer = window.setTimeout(() => {
      void flushPending();
    }, 0);
    const onOnline = () => {
      void flushPending();
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  async function queueFeed() {
    const clean = feedNote.trim();
    if (!clean) {
      setNote(lang === "es" ? "Escribe una nota de alimento primero" : "Enter a feed note first");
      return;
    }
    const id = crypto.randomUUID();
    const job: OutboxJob = { id, note: clean, at: Date.now() };
    try {
      await putJob(job);
    } catch {
      // Proceed to direct sync even if IndexedDB is unavailable.
    }
    try {
      const res = await syncOutboxAction(id, clean);
      if (res?.ok) {
        try {
          await deleteJob(id);
        } catch {
          // Ignore cleanup errors once server sync succeeded.
        }
        setFeedNote("");
        setNote(lang === "es" ? "Sincronizado" : "Synced to the barn book");
      } else {
        setNote(res?.error || (lang === "es" ? "Guardado sin señal" : "Saved offline"));
      }
    } catch {
      setNote(lang === "es" ? "Guardado sin señal" : "Saved offline");
    }
  }

  async function handleSaveWords(formEl: HTMLFormElement) {
    try {
      const res = await saveFreeTextAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setVocabStatus(lang === "es" ? "Guardado en la lista del establo" : "Saved to the barn list");
      } else {
        setVocabStatus(res?.error || (lang === "es" ? "No se pudo guardar" : "Could not save words"));
      }
    } catch {
      setVocabStatus(lang === "es" ? "No se pudo guardar" : "Could not save words");
    }
  }

  return (
    <div className="grid gap-3">
      <Card>
        <h2 className="text-[18px]">{lang === "es" ? "Alimento" : "Log feed"}</h2>
        <div className="mt-2 grid gap-2">
          <input
            className="input"
            aria-label={lang === "es" ? "Nota de alimento" : "Feed note"}
            value={feedNote}
            onChange={(e) => setFeedNote(e.target.value)}
            placeholder={lang === "es" ? "Ej. 2 medidas de grano, heno AM" : "e.g. 2 scoops grain, AM hay"}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setLang("en")}>English</Button>
            <Button type="button" onClick={() => setLang("es")}>Español</Button>
            <Button type="button" variant="primary" onClick={() => void queueFeed()}>
              {lang === "es" ? "Anotar alimento" : "Log feed"}
            </Button>
          </div>
        </div>
        {note ? <p role="status" className="mt-2 text-[15px] text-muted">{note}</p> : null}
      </Card>
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveWords(e.currentTarget);
          }}
          className="grid gap-2"
        >
          <h2 className="text-[18px]">{lang === "es" ? "Tus palabras del establo" : "Your barn words"}</h2>
          <select className="input" aria-label={lang === "es" ? "Tipo" : "Kind"} name="kind" defaultValue="feed" required>
            <option value="feed">{lang === "es" ? "Alimento" : "Feed"}</option>
            <option value="breed">{lang === "es" ? "Raza" : "Breed"}</option>
            <option value="discipline">{lang === "es" ? "Disciplina" : "Discipline"}</option>
            <option value="goal">{lang === "es" ? "Meta" : "Goal"}</option>
          </select>
          <input className="input" name="raw" aria-label={lang === "es" ? "Palabra" : "Word"} placeholder={lang === "es" ? "Como lo dices tú" : "How you say it"} required />
          <Button type="submit" variant="primary">{lang === "es" ? "Guardar" : "Save word"}</Button>
          {vocabStatus ? <p role="status">{vocabStatus}</p> : null}
        </form>
      </Card>
    </div>
  );
}
