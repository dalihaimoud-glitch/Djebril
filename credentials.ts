import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { studioCredentials, type StudioCredential } from "@/db/schema";
import { DEFAULT_PASSWORD, DEFAULT_RESET_CODE, verifyPassword } from "@/lib/auth";
import { cleanSecret, hashSecret, verifySecret } from "@/lib/password";

/**
 * Les identifiants vivent en base de données pour survivre à un changement
 * d’environnement. Le mot de passe de l’environnement sert uniquement de
 * solution de repli si aucune fiche n’existe encore.
 */

const FALLBACK_PASSWORD = DEFAULT_PASSWORD;
const FALLBACK_RESET_CODE = DEFAULT_RESET_CODE;

async function getCredentialRow() {
  const rows = await db
    .select()
    .from(studioCredentials)
    .orderBy(desc(studioCredentials.updatedAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function hasCustomPassword() {
  try {
    const row = await getCredentialRow();
    return Boolean(row?.passwordHash);
  } catch {
    return false;
  }
}

export async function verifyStudioPassword(candidate: string) {
  const secret = cleanSecret(candidate);
  if (!secret || secret.length > 100) return false;

  try {
    const row = await getCredentialRow();
    if (row?.passwordHash) {
      return verifySecret(secret, row.passwordHash);
    }
  } catch (error) {
    console.error("Unable to read stored credentials:", error);
  }

  // Le mot de passe de départ est écrit dans le code source : il est donc
  // public. Sur une application accessible sur internet, il doit être
  // désactivé pour empêcher n’importe quel visiteur d’entrer.
  return allowsDefaultPasswordFallback() && verifyPassword(secret);
}

/** Le repli sur le mot de passe de départ n’est toléré qu’en développement. */
export function allowsDefaultPasswordFallback() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_DEFAULT_PASSWORD === "1";
}

export async function verifyResetCode(candidate: string) {
  const secret = cleanSecret(candidate);
  if (!secret || secret.length > 100) return false;

  try {
    const row = await getCredentialRow();
    if (row?.resetCodeHash) {
      return verifySecret(secret, row.resetCodeHash);
    }
  } catch (error) {
    console.error("Unable to read reset code:", error);
  }

  if (process.env.STUDIO_RESET_CODE) {
    return cleanSecret(process.env.STUDIO_RESET_CODE) === secret;
  }

  // En production, aucun code de secours par défaut : la valeur doit venir de
  // vos variables d’environnement, sinon la récupération reste impossible.
  return !isProductionDeployment() && secret === FALLBACK_RESET_CODE;
}

export function isProductionDeployment() {
  return process.env.NODE_ENV === "production";
}

export async function setStudioPassword(password: string) {
  const hash = await hashSecret(cleanSecret(password));
  let row: StudioCredential | null = null;

  try {
    row = await getCredentialRow();
  } catch {
    row = null;
  }

  if (row) {
    await db
      .update(studioCredentials)
      .set({
        passwordHash: hash,
        // Invalide toutes les sessions déjà ouvertes ailleurs.
        sessionVersion: row.sessionVersion + 1,
        updatedAt: new Date(),
      })
      .where(eq(studioCredentials.id, row.id));
  } else {
    await db.insert(studioCredentials).values({
      passwordHash: hash,
      resetCodeHash: await hashSecret(process.env.STUDIO_RESET_CODE || FALLBACK_RESET_CODE),
      sessionVersion: 1,
    });
  }

}

export function getFallbackPassword() {
  return FALLBACK_PASSWORD;
}

export function getFallbackResetCode() {
  return process.env.STUDIO_RESET_CODE || FALLBACK_RESET_CODE;
}
