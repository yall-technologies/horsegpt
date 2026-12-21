"use client";
import { useEffect, useRef } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, opts: { sitekey: string }) => void };
  }
}

export function TurnstileField({ siteKey }: { siteKey: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !box.current) return;
    const mount = () => { if (box.current && window.turnstile) window.turnstile.render(box.current, { sitekey: siteKey }); };
    if (window.turnstile) { mount(); return; }
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = mount;
    document.head.appendChild(script);
  }, [siteKey]);
  if (!siteKey) return null;
  return <div ref={box} className="cf-turnstile" />;
}
