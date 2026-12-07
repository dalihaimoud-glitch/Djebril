/**
 * Session « studio clair » : un cookie httpOnly signé en HMAC‑SHA256, relié à
 * une version de session en base de données. Changer le mot de passe incrémente
 * cette version et invalide immédiatement toutes les sessions émises avant.
 */

import { desc } from "drizzle-orm";
import { db } from "@/db";
import { studioCredentials } from "@/db/schema";

export const SESSION_COOKIE = "studio_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 heures

export const DEFAULT_PASSWORD = "studio-clair-2026";
export const DEFAULT_RESET_CODE = "studio-secours-2026";
const DEFAULT_SECRET = "studio-clair-local-secret";

type SessionPayload = {
  sub: string;
  ver: number;
  exp: number;
};

function getSecret() {
  return process.env.STUDIO_SESSION_SECRET || DEFAULT_SECRET;
}

export function getStudioPassword() {
  return process.env.STUDIO_PASSWORD || DEFAULT_PASSWORD;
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

/**
 * Version de session courante, relue à chaque vérification. Aucun cache :
 * une session révoquée doit être refusée immédiatement, et un jeton tout
 * juste émis doit être accepté sans délai.
 */
export async function getCurrentSessionVersion() {
  try {
    const rows = await db
      .select({ version: studioCredentials.sessionVersion })
      .from(studioCredentials)
      .orderBy(desc(studioCredentials.updatedAt))
      .limit(1);
    return rows[0]?.version ?? 1;
  } catch (error) {
    console.error("Unable to read the session version:", error);
    // Impossible de vérifier : on refuse l’accès (échec fermé).
    return -1;
  }
}

export async function createSessionToken(owner = "studio") {
  const version = await getCurrentSessionVersion();
  const payload: SessionPayload = {
    sub: owner,
    ver: version > 0 ? version : 1,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await sign(encodedPayload);
  return `${encodedPayload}.${toBase64Url(signature)}`;
}

export async function verifySessionToken(token?: string | null) {
  if (!token) return false;
  const [encodedPayload, encodedSignature] = token.split(".");
  if (!encodedPayload || !encodedSignature) return false;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedPayload))) as SessionPayload;
  } catch {
    return false;
  }

  if (!payload?.exp || payload.exp * 1000 < Date.now()) return false;
  if (!Number.isFinite(payload.ver)) return false;

  const expected = await sign(encodedPayload);
  const provided = fromBase64Url(encodedSignature);
  if (expected.length !== provided.length) return false;

  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= (expected[index] ?? 0) ^ (provided[index] ?? 0);
  }
  if (difference !== 0) return false;

  const currentVersion = await getCurrentSessionVersion();
  // -1 = impossible de vérifier : on refuse l’accès (échec fermé).
  if (currentVersion < 0) return false;
  return payload.ver === currentVersion;
}

export function verifyPassword(candidate: string) {
  const expected = getStudioPassword();
  const provided = Uint8Array.from(candidate, (char) => char.charCodeAt(0) & 0x7f);
  const reference = Uint8Array.from(expected, (char) => char.charCodeAt(0) & 0x7f);
  if (provided.length !== reference.length) return false;

  let difference = 0;
  for (let index = 0; index < reference.length; index += 1) {
    difference |= provided[index] ^ reference[index];
  }
  return difference === 0;
}

export function isSecureRequest(request: Request) {
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (protocol) return protocol === "https" || protocol === "https:";
  return new URL(request.url).protocol === "https:";
}

/**
 * Attributs du cookie de session. En HTTPS, on utilise SameSite=None pour que
 * la session fonctionne même quand l’application est affichée dans un cadre
 * (aperçu intégré), là où un cookie « Lax » serait refusé par le navigateur.
 */
export function sessionCookieOptions(request: Request) {
  const secure = isSecureRequest(request);
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? ("none" as const) : ("lax" as const),
    path: "/",
  };
}
