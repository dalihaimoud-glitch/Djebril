import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { clientProjects } from "@/db/schema";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { checkAttempts, registerFailure } from "@/lib/rate-limit";
import {
  clientIdentifier,
  invalidBodyResponse,
  isTrustedRequest,
  readJsonBody,
  sanitizeText,
  tooLargeResponse,
  untrustedResponse,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = ["Brief prêt", "En cours", "À optimiser", "En ligne"];
const MAX_WEBSITE_LENGTH = 255;
const CREATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_CREATIONS = 25;

/** Rejette les schémas d’URL dangereux (javascript:, data:, vbscript:…). */
function safeWebsite(value: string) {
  if (!value) return "";
  const scheme = /^[a-z][a-z0-9+.-]*:/i.exec(value)?.[0]?.toLowerCase();
  if (scheme && scheme !== "http:" && scheme !== "https:") return "";
  return value.slice(0, MAX_WEBSITE_LENGTH);
}

async function isAuthenticated() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

async function requireSession() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
  }
  return null;
}

export async function GET() {
  const denied = await requireSession();
  if (denied) return denied;

  try {
    const projects = await db.select().from(clientProjects).orderBy(desc(clientProjects.createdAt));
    return NextResponse.json({
      projects: projects.map((project) => ({
        ...project,
        createdAt: project.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Unable to load client projects:", error);
    return NextResponse.json({ error: "Impossible de charger les projets." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return untrustedResponse();

  const denied = await requireSession();
  if (denied) return denied;

  const key = clientIdentifier(request);
  const gate = await checkAttempts(key, "create-project", MAX_CREATIONS, CREATE_WINDOW_MS);
  if (gate.blocked) {
    return NextResponse.json({ error: "Trop de créations en peu de temps. Réessayez plus tard." }, { status: 429 });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.reason === "too-large" ? tooLargeResponse() : invalidBodyResponse();
  }

  const input = (parsed.data ?? {}) as Record<string, unknown>;
  const name = sanitizeText(input.name, 160);
  const industry = sanitizeText(input.industry, 120);
  const website = safeWebsite(sanitizeText(input.website, MAX_WEBSITE_LENGTH));
  const objective = sanitizeText(input.objective, 500);

  if (!name || !industry || !objective) {
    return NextResponse.json(
      { error: "Renseignez le nom, le secteur et l’objectif du projet." },
      { status: 400 },
    );
  }

  try {
    const [project] = await db
      .insert(clientProjects)
      .values({ name, industry, website: website || null, objective })
      .returning();

    return NextResponse.json(
      { project: { ...project, createdAt: project.createdAt.toISOString() } },
      { status: 201 },
    );
  } catch (error) {
    console.error("Unable to create client project:", error);
    await registerFailure(key, "create-project", CREATE_WINDOW_MS);
    return NextResponse.json({ error: "Le projet n’a pas pu être enregistré." }, { status: 500 });
  }
}
