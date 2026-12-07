/**
 * Session « studio clair » : un cookie httpOnly signé en HMAC‑SHA256, relié à
 * une version de session en base de données. Changer le mot de passe incrémente
 * cette version et invalide immédiatement toutes les sessions émises avant.
 */

import { desc } from "drizzle-orm";
import { db } from "@/db";
import { studioCredentials } from "@/db/schema";
import { readSignedSessionToken, SESSION_TTL_SECONDS, signSessionPayload, type SessionPayload } from "@/lib/session-token";

export { SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/session-token";

export const DEFAULT_PASSWORD = "studio-clair-2026";
export const DEFAULT_RESET_CODE = "studio-secours-2026";

export function getStudioPassword() {
  return process.env.STUDIO_PASSWORD || DEFAULT_PASSWORD;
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
  return signSessionPayload(payload);
}

export async function verifySessionToken(token?: string | null) {
  const payload = await readSignedSessionToken(token);
  if (!payload) return false;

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
