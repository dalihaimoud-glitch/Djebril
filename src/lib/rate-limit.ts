import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { authAttempts } from "@/db/schema";

/**
 * Compteur d’essais enregistré en base de données : le blocage survit à un
 * redémarrage du serveur, contrairement à une mémoire en process.
 */

const RETENTION_MS = 24 * 60 * 60 * 1000;

export type AttemptCheck = {
  blocked: boolean;
  retryAfterMinutes: number;
};

async function readRow(identifier: string, kind: string) {
  const rows = await db
    .select()
    .from(authAttempts)
    .where(and(eq(authAttempts.identifier, identifier), eq(authAttempts.kind, kind)))
    .limit(1);
  return rows[0] ?? null;
}

export async function checkAttempts(identifier: string, kind: string, max: number, windowMs: number): Promise<AttemptCheck> {
  try {
    const row = await readRow(identifier, kind);
    if (!row) return { blocked: false, retryAfterMinutes: 0 };

    const elapsed = Date.now() - new Date(row.windowStart).getTime();
    if (elapsed >= windowMs) return { blocked: false, retryAfterMinutes: 0 };

    if (row.attempts >= max) {
      const remaining = Math.max(windowMs - elapsed, 60_000);
      return { blocked: true, retryAfterMinutes: Math.max(Math.ceil(remaining / 60_000), 1) };
    }

    return { blocked: false, retryAfterMinutes: 0 };
  } catch (error) {
    console.error("Unable to read attempt counters:", error);
    // En cas d’incident de base de données, on ne bloque pas par erreur mais
    // les autres défenses (mot de passe, session) restent actives.
    return { blocked: false, retryAfterMinutes: 0 };
  }
}

export async function registerFailure(identifier: string, kind: string, windowMs: number) {
  const now = new Date();

  try {
    const row = await readRow(identifier, kind);

    if (!row) {
      await db.insert(authAttempts).values({ identifier, kind, attempts: 1, windowStart: now, updatedAt: now });
      return;
    }

    const expired = Date.now() - new Date(row.windowStart).getTime() >= windowMs;
    await db
      .update(authAttempts)
      .set({
        attempts: expired ? 1 : row.attempts + 1,
        windowStart: expired ? now : row.windowStart,
        updatedAt: now,
      })
      .where(eq(authAttempts.id, row.id));

    await db.delete(authAttempts).where(lt(authAttempts.windowStart, new Date(Date.now() - RETENTION_MS)));
  } catch (error) {
    console.error("Unable to record attempt:", error);
  }
}

export async function clearFailures(identifier: string, kind: string) {
  try {
    await db.delete(authAttempts).where(and(eq(authAttempts.identifier, identifier), eq(authAttempts.kind, kind)));
  } catch (error) {
    console.error("Unable to clear attempts:", error);
  }
}
