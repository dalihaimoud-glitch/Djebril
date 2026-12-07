import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Sert à vérifier, côté navigateur, que le cookie de session a bien été
 * accepté. La route est protégée : 200 = session active, 401 = cookie absent.
 */
export async function GET() {
  return NextResponse.json({ authenticated: true });
}
