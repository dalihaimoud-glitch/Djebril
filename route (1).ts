import { NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { isTrustedRequest, untrustedResponse } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return untrustedResponse();

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: "",
    ...sessionCookieOptions(request),
    maxAge: 0,
  });
  return response;
}
