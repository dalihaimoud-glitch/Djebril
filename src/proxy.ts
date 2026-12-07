import { NextResponse, type NextRequest } from "next/server";
// Le proxy s’exécute en environnement edge, sans accès à PostgreSQL : il ne
// vérifie que la signature et l’expiration du cookie. Les routes API et les
// pages serveur refont la vérification complète (sessions révoquées incluses).
import { readSignedSessionToken, SESSION_COOKIE } from "@/lib/session-token";

const PUBLIC_PATHS = ["/connexion", "/api/auth/login", "/api/auth/reset", "/api/health"];

// Chemins sondés automatiquement par les bots d’exploitation : aucune raison
// légitime d’y accéder, on répond immédiatement sans toucher la base.
const BLOCKED_PATHS = [
  "/.env",
  "/.git",
  "/wp-admin",
  "/wp-login.php",
  "/administrator",
  "/phpmyadmin",
  "/admin.php",
  "/config.php",
  "/xmlrpc.php",
  "/.aws",
  "/.ssh",
  "/vendor/phpunit",
  "/actuator",
];

function isBlockedPath(pathname: string) {
  const lower = pathname.toLowerCase();
  return BLOCKED_PATHS.some((path) => lower === path || lower.startsWith(`${path}/`) || lower.startsWith(path));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isBlockedPath(pathname)) {
    return NextResponse.json({ error: "Ressource indisponible." }, { status: 404 });
  }

  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (isPublic) {
    // La redirection d’un visiteur déjà connecté hors de /connexion est faite
    // par la page elle-même, après vérification complète de la session.
    return NextResponse.next();
  }

  const authenticated = Boolean(await readSignedSessionToken(request.cookies.get(SESSION_COOKIE)?.value));

  if (!authenticated) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
    }
    const loginUrl = new URL("/connexion", request.url);
    if (pathname !== "/") loginUrl.searchParams.set("suite", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
