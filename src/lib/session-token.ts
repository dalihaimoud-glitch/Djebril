/**
 * Jetons de session signés en HMAC‑SHA256, sans aucun accès à la base de
 * données. Ce module n’utilise que Web Crypto : il peut donc être importé par
 * le proxy, qui s’exécute dans un environnement edge où le pilote PostgreSQL
 * n’est pas disponible.
 */

export const SESSION_COOKIE = "studio_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 heures

const DEFAULT_SECRET = "studio-clair-local-secret";

export type SessionPayload = {
  sub: string;
  ver: number;
  exp: number;
};

function getSecret() {
  return process.env.STUDIO_SESSION_SECRET || DEFAULT_SECRET;
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function sign(value: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return new Uint8Array(signature);
}

export async function signSessionPayload(payload: SessionPayload) {
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await sign(encodedPayload);
  return `${encodedPayload}.${toBase64Url(signature)}`;
}

/**
 * Vérifie la signature et l’expiration du jeton. Ne contrôle pas la version
 * de session en base : utilisez `verifySessionToken` (lib/auth) côté serveur
 * pour refuser aussi les sessions révoquées.
 */
export async function readSignedSessionToken(token?: string | null): Promise<SessionPayload | null> {
  if (!token) return null;
  const [encodedPayload, encodedSignature] = token.split(".");
  if (!encodedPayload || !encodedSignature) return null;

  let payload: SessionPayload;
  let provided: Uint8Array;
  try {
    payload = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedPayload))) as SessionPayload;
    provided = fromBase64Url(encodedSignature);
  } catch {
    return null;
  }

  if (!payload?.exp || payload.exp * 1000 < Date.now()) return null;
  if (!Number.isFinite(payload.ver)) return null;

  const expected = await sign(encodedPayload);
  if (expected.length !== provided.length) return null;

  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= (expected[index] ?? 0) ^ (provided[index] ?? 0);
  }
  return difference === 0 ? payload : null;
}
