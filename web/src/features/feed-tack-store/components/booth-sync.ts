"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sendSale } from "../actions/booth-send";
import { afterSend, sendArgs, shopSales, staleSales, waitingSales, type BoothSale, type SendResult } from "../domain/booth-queue";
import { dropStored, keepStored, readStored } from "../domain/pos-offline";

const SYNC_EVERY_MS = 30_000;

/** One try for every waiting sale, oldest first. Stops at the first one that couldn't get through. */
async function sendWaiting(shop: string): Promise<boolean> {
  let again = false;
  const stored = async (key: string) => shopSales(await readStored(), shop).find((s) => s.offlineKey === key);
  for (const { offlineKey } of waitingSales(shopSales(await readStored(), shop))) {
    // Read again: it may have been undone while an earlier one was sending.
    const sale = await stored(offlineKey);
    if (!sale) continue;
    // Marked before sending: from here on it may be in the database, so an undo must take it back there too.
    await keepStored({ ...sale, maybeSent: true });
    let result: SendResult;
    try {
      result = await sendSale(sendArgs(sale));
    } catch {
      result = { ok: false, error: "", refused: false };
    }
    const now = await stored(offlineKey);
    if (!now) continue;
    if (now.voided && !sale.voided) {
      // Undone while it was on its way.
      if (!result.ok && result.refused) await dropStored(sale.offlineKey);
      else again = result.ok;
      continue;
    }
    const next = afterSend(sale, result);
    if (next) await keepStored(next);
    else await dropStored(sale.offlineKey);
    if (!result.ok && !result.refused) break;
  }
  for (const key of staleSales(shopSales(await readStored(), shop))) await dropStored(key);
  return again;
}

export function useBoothSales(shop: string) {
  const [sales, setSales] = useState<BoothSale[]>([]);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const more = useRef(false);
  const reload = useCallback(async () => setSales(shopSales(await readStored(), shop)), [shop]);

  const sync = useCallback(async () => {
    if (busy.current) { more.current = true; return; }
    busy.current = true;
    setSending(true);
    try {
      do {
        more.current = false;
        if (await sendWaiting(shop)) more.current = true;
      } while (more.current);
    } catch {
      // The device's store failed; the sales stay where they are.
    } finally {
      busy.current = false;
      setSending(false);
      await reload().catch(() => undefined);
    }
  }, [shop, reload]);

  useEffect(() => {
    const go = () => void sync();
    const first = setTimeout(go, 0);
    const timer = setInterval(go, SYNC_EVERY_MS);
    window.addEventListener("online", go);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("online", go);
    };
  }, [sync]);

  /** Keeps a change on the device first, then tries to send. false: the device couldn't keep it. */
  const change = useCallback(async (key: string, next: BoothSale | null) => {
    try {
      if (next) await keepStored(next);
      else await dropStored(key);
    } catch {
      return false;
    }
    await reload().catch(() => undefined);
    void sync();
    return true;
  }, [reload, sync]);

  return { sales, sending, sync, change };
}
