import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions } from "@/lib/auth";
import { setStudioPassword, verifyResetCode } from "@/lib/credentials";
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

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 100;

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return untrustedResponse();

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.reason === "too-large" ? tooLargeResponse() : invalidBodyResponse();
  }

  const input = (parsed.data ?? {}) as Record<string, unknown>;
  const code = typeof input.code === "string" ? cleanSecret(input.code) : "";
  const newPassword = typeof input.newPassword === "string" ? cleanSecret(input.newPassword) : "";

  const key = clientIdentifier(request);
  const gate = await checkAttempts(key, "reset", MAX_ATTEMPTS, WINDOW_MS);
  if (gate.blocked) {
    return NextResponse.json(
      {
        error: `Trop d’essais. Réessayez dans environ ${gate.retryAfterMinutes} minute${gate.retryAfterMinutes > 1 ? "s" : ""}.`,
      },
      { status: 429 },
    );
  }

  if (!(await verifyResetCode(code))) {
    await registerFailure(key, "reset", WINDOW_MS);
    return NextResponse.json({ error: "Code de secours incorrect." }, { status: 401 });
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Le nouveau mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.` },
      { status: 400 },
    );
  }

  if (newPassword.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: "Le mot de passe est trop long (100 caractères maximum)." }, { status: 400 });
  }

  try {
    await setStudioPassword(newPassword);
  } catch (error) {
    console.error("Unable to store the new password:", error);
    return NextResponse.json({ error: "Le mot de passe n’a pas pu être enregistré." }, { status: 500 });
  }

  await clearFailures(key, "reset");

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
