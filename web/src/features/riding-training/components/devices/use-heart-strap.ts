"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { parseHeartRate } from "../../domain/heart-rate";

// Web Bluetooth isn't in TypeScript's own browser types, so only the parts used here are described.
type Characteristic = EventTarget & { value?: DataView; startNotifications(): Promise<unknown> };
type Server = { getPrimaryService(name: string): Promise<{ getCharacteristic(name: string): Promise<Characteristic> }> };
type Device = EventTarget & { id: string; name?: string; gatt?: { connect(): Promise<Server>; disconnect(): void; connected: boolean } };
type Bluetooth = { requestDevice(o: { filters: { services: string[] }[] }): Promise<Device> };
const bluetooth = () => (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth;

export type StrapState = "off" | "connecting" | "on" | "lost";

/** A heart-rate strap over Bluetooth. connect() must be called from a tap; it returns null when nothing was connected. */
export function useHeartStrap({ onReading }: { onReading?: (bpm: number) => void } = {}) {
  const supported = useBrowserValue(() => Boolean(bluetooth()), false);
  const [state, setState] = useState<StrapState>("off");
  const [bpm, setBpm] = useState<number | null>(null);
  const device = useRef<Device | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const reading = useRef(onReading);
  useEffect(() => { reading.current = onReading; }, [onReading]);

  const release = useCallback(() => {
    stop.current?.();
    stop.current = null;
    device.current?.gatt?.disconnect();
    device.current = null;
  }, []);
  useEffect(() => release, [release]);

  const disconnect = useCallback(() => { release(); setState("off"); setBpm(null); }, [release]);

  const connect = useCallback(async (): Promise<{ id: string; name: string } | null> => {
    const ble = bluetooth();
    if (!ble) return null;
    release();
    setBpm(null);
    setState("connecting");
    try {
      const found = await ble.requestDevice({ filters: [{ services: ["heart_rate"] }] });
      device.current = found;
      const server = await found.gatt?.connect();
      if (!server) throw new Error("no connection");
      const value = await (await server.getPrimaryService("heart_rate")).getCharacteristic("heart_rate_measurement");
      const onValue = () => {
        const n = value.value ? parseHeartRate(value.value) : null;
        if (n === null) return;
        setBpm(n);
        reading.current?.(n);
      };
      const onLost = () => { setState("lost"); setBpm(null); };
      value.addEventListener("characteristicvaluechanged", onValue);
      found.addEventListener("gattserverdisconnected", onLost);
      stop.current = () => {
        value.removeEventListener("characteristicvaluechanged", onValue);
        found.removeEventListener("gattserverdisconnected", onLost);
      };
      await value.startNotifications();
      setState("on");
      return { id: found.id, name: found.name ?? "Heart-rate strap" };
    } catch {
      release();
      setState("off");
      return null;
    }
  }, [release]);

  return { supported, state, bpm, connect, disconnect };
}
