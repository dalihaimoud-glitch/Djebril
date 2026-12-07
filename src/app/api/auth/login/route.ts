import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions } from "@/lib/auth";
import { allowsDefaultPasswordFallback, hasCustomPassword, verifyStudioPassword } from "@/lib/credentials";
import { cleanSecret } from "@/lib/password";
import { checkAttempts, clearFailures, registerFailure } from "@/lib/rate-limit";
import {
  clientIdentifier,
  invalidBodyResponse,
  isTrustedRequest,
  readJsonBody,
  tooLargeResponse,
  untrustedResponse,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 6;

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return untrustedResponse();

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.reason === "too-large" ? tooLargeResponse() : invalidBodyResponse();
  }

  const body = parsed.data as Record<string, unknown>;
  const password = typeof body?.password === "string" ? cleanSecret(body.password) : "";

  if (!password) {
    return NextResponse.json({ error: "Entrez votre mot de passe." }, { status: 400 });
  }

  const key = clientIdentifier(request);
  const gate = await checkAttempts(key, "login", MAX_ATTEMPTS, WINDOW_MS);
  if (gate.blocked) {
    return NextResponse.json(
      {
        error: `Trop d’essais. Réessayez dans environ ${gate.retryAfterMinutes} minute${gate.retryAfterMinutes > 1 ? "s" : ""}.`,
      },
      { status: 429 },
    );
  }

  if (!(await verifyStudioPassword(password))) {
    await registerFailure(key, "login", WINDOW_MS);

    const message = (await hasCustomPassword()) || allowsDefaultPasswordFallback()
      ? "Mot de passe incorrect. Vérifiez les majuscules, les accents et les espaces. Sinon utilisez « Mot de passe oublié ? »."
      : "Le mot de passe par défaut est désactivé sur cette installation. Utilisez « Mot de passe oublié ? » avec votre code de secours.";

    return NextResponse.json({ error: message }, { status: 401 });
  }

  await clearFailures(key, "login");

  const token = await createSessionToken();
  const response = NextResponse.json({ ok: true, redirect: "/" });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    ...sessionCookieOptions(request),
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
