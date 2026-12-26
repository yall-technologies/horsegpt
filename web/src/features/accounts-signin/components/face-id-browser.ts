"use client";
import { addPasskey } from "../actions/add-passkey";
import { provePasskey } from "../actions/prove-passkey";
import { startPasskey } from "../actions/start-passkey";
import { PASSKEY_ALGORITHM_IDS, deviceName, fromUrl64, toUrl64 } from "../domain/passkey-browser";
import type { PasskeyResult } from "../domain/passkey-types";

const no = (message: string): PasskeyResult => ({ ok: false, message });
const UNSUPPORTED = "This browser can't use Face ID or Touch ID. Try Safari or Chrome on your phone.";
const CANCELLED = "Face ID was cancelled. Nothing changed.";
const supported = () => typeof window !== "undefined" && "PublicKeyCredential" in window && Boolean(navigator.credentials);

/** Asks the device to check who is holding it, and tells the server. */
export async function checkFaceId(): Promise<PasskeyResult> {
  if (!supported()) return no(UNSUPPORTED);
  const start = await startPasskey("prove");
  if (!start) return no("Face ID didn't start. Check your signal and try again.");
  if (!start.known.length) return no("Link this device in Settings first.");
  try {
    const got = await navigator.credentials.get({ publicKey: {
      challenge: fromUrl64(start.challenge), rpId: start.site, userVerification: "required",
      allowCredentials: start.known.map((id) => ({ type: "public-key", id: fromUrl64(id) })),
    } }) as PublicKeyCredential | null;
    if (!got) return no(CANCELLED);
    const r = got.response as AuthenticatorAssertionResponse;
    return await provePasskey({ challenge: start.challenge, credentialId: got.id, clientDataJSON: toUrl64(r.clientDataJSON), authenticatorData: toUrl64(r.authenticatorData), signature: toUrl64(r.signature) });
  } catch { return no(CANCELLED); }
}

/** Links this device. A second device needs a check on the first. */
export async function linkFaceId(another: boolean): Promise<PasskeyResult> {
  if (!supported()) return no(UNSUPPORTED);
  if (another) {
    const first = await checkFaceId();
    if (!first.ok) return first;
  }
  const start = await startPasskey("add");
  if (!start) return no("Face ID didn't start. Check your signal and try again.");
  try {
    const made = await navigator.credentials.create({ publicKey: {
      challenge: fromUrl64(start.challenge), rp: { id: start.site, name: "HorseGPT" },
      user: { id: new TextEncoder().encode(start.userId), name: start.name, displayName: start.name },
      pubKeyCredParams: PASSKEY_ALGORITHM_IDS.map((alg) => ({ type: "public-key", alg })),
      authenticatorSelection: { userVerification: "required", residentKey: "preferred" },
      excludeCredentials: start.known.map((id) => ({ type: "public-key", id: fromUrl64(id) })),
    } }) as PublicKeyCredential | null;
    const r = made?.response as AuthenticatorAttestationResponse | undefined;
    const key = r?.getPublicKey();
    if (!made || !r || !key) return no(CANCELLED);
    return await addPasskey({ challenge: start.challenge, credentialId: made.id, publicKey: toUrl64(key), algorithm: r.getPublicKeyAlgorithm(),
      clientDataJSON: toUrl64(r.clientDataJSON), authenticatorData: toUrl64(r.getAuthenticatorData()), label: deviceName(navigator.userAgent) });
  } catch { return no(CANCELLED); }
}
