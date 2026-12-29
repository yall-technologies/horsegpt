// Pretend second services for email, texts and phone alerts, with nothing of the real ones in them. Each keeps what it was given to carry.
export function pretendMessages() {
  const box = { email: [], text: [], alert: [] };
  const sentKeys = new Set();
  let down = false;
  return {
    box,
    goDown: () => { down = true; },
    email: {
      name: "pretend-mail", ready: () => true, check: async () => ({ status: down ? 500 : 200 }),
      async send(email, key) {
        if (down) return { ok: false, reason: "network" };
        if (!email.to.includes("@")) return { ok: false, reason: "bad_address" };
        if (!key || !sentKeys.has(key)) box.email.push(email);
        sentKeys.add(key);
        return { ok: true, id: `mail-${key ?? box.email.length}` };
      },
    },
    text: {
      name: "pretend-text", ready: () => true,
      async send({ phone, why }) {
        if (down) return { error: { message: "too many texts", status: 429 } };
        box.text.push({ phone, why });
        return { error: null };
      },
    },
    alert: {
      name: "pretend-alert", ready: () => true, makeKeys: () => ({ public_key: "pub", private_key: "priv" }),
      async send({ to, words }) {
        if (down) return { status: undefined };
        box.alert.push({ to: to.endpoint, words });
        return { status: 201 };
      },
    },
  };
}
