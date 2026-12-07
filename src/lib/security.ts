/**
 * Outils de défense côté serveur : contrôle d’origine (anti‑CSRF), limites de
 * taille des requêtes et nettoyage des entrées utilisateur.
 */

const MAX_BODY_BYTES = 8 * 1024;

export function clientIdentifier(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const real = request.headers.get("x-real-ip")?.trim();
  const raw = forwarded || real || "local";
  // On garde une trace utile au blocage sans stocker l’historique complet.
  return raw.slice(0, 80) || "local";
}

/**
 * Vérifie que la requête provient bien de cette application. Les navigateurs
 * envoient `Origin` sur les requêtes sensibles et `Sec-Fetch-Site` sur les
 * requêtes cross‑site : on s’en sert pour bloquer un site tiers qui tenterait
 * d’exécuter une action avec la session d’un visiteur.
 */
export function isTrustedRequest(request: Request) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");

  if (!origin) {
    if (fetchSite) return fetchSite === "same-origin" || fetchSite === "none";
    // Client non navigateur (tests, appels internes) sans indice cross‑site.
    return true;
  }

  try {
    const originHost = new URL(origin).host;
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost || request.headers.get("host") || new URL(request.url).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export async function readJsonBody(request: Request) {
  const declaredSize = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredSize) && declaredSize > MAX_BODY_BYTES) {
    return { ok: false as const, reason: "too-large" };
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false as const, reason: "too-large" };
  }

  try {
    return { ok: true as const, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false as const, reason: "invalid-json" };
  }
}

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g;

/** Nettoie une valeur saisie : supprime les caractères de contrôle et borne la taille. */
export function sanitizeText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  const cleaned = value
    .replace(CONTROL_CHARACTERS, " ")
    // Les séquences d’octets invalides deviennent U+FFFD : on les retire plutôt
    // que d’enregistrer un contenu illisible.
    .replace(/\uFFFD/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLength);
}

export function tooLargeResponse() {
  return Response.json({ error: "La requête est trop volumineuse." }, { status: 413 });
}

export function untrustedResponse() {
  return Response.json({ error: "Requête refusée pour des raisons de sécurité." }, { status: 403 });
}

export function invalidBodyResponse() {
  return Response.json({ error: "Requête invalide." }, { status: 400 });
}
