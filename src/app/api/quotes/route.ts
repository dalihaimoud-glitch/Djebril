import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { clientQuotes } from "@/db/schema";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { OFFER_MONTHLY, OFFER_SETUP } from "@/lib/offers";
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

const QUOTE_WINDOW_MS = 10 * 60 * 1000;
const MAX_QUOTES = 30;

const ALLOWED_STATUSES = ["Brouillon", "Envoyé", "Accepté", "Refusé"];

function clampInteger(value: unknown, min: number, max: number, fallback: number) {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.round(parsed), min), max);
}

async function requireSession() {
  const cookieStore = await cookies();
  if (!(await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value))) {
    return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
  }
  return null;
}

export async function GET() {
  const denied = await requireSession();
  if (denied) return denied;

  try {
    const quotes = await db.select().from(clientQuotes).orderBy(desc(clientQuotes.createdAt));
    return NextResponse.json({
      quotes: quotes.map((quote) => ({ ...quote, createdAt: quote.createdAt.toISOString() })),
    });
  } catch (error) {
    console.error("Unable to load quotes:", error);
    return NextResponse.json({ error: "Impossible de charger les devis." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return untrustedResponse();

  const denied = await requireSession();
  if (denied) return denied;

  const key = clientIdentifier(request);
  const gate = await checkAttempts(key, "create-quote", MAX_QUOTES, QUOTE_WINDOW_MS);
  if (gate.blocked) {
    return NextResponse.json({ error: "Trop de devis créés en peu de temps. Réessayez plus tard." }, { status: 429 });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.reason === "too-large" ? tooLargeResponse() : invalidBodyResponse();
  }

  const input = (parsed.data ?? {}) as Record<string, unknown>;
  const clientName = sanitizeText(input.clientName, 160);
  const city = sanitizeText(input.city, 120);
  const startDate = sanitizeText(input.startDate, 20);
  const statusRaw = sanitizeText(input.status, 32);
  const status = ALLOWED_STATUSES.includes(statusRaw) ? statusRaw : "Envoyé";

  if (!clientName) {
    return NextResponse.json({ error: "Indiquez le nom du client." }, { status: 400 });
  }

  try {
    const [quote] = await db
      .insert(clientQuotes)
      .values({
        clientName,
        city,
        startDate,
        status,
        setupPrice: clampInteger(input.setupPrice, 0, 100000, OFFER_SETUP.price),
        monthlyPrice: clampInteger(input.monthlyPrice, 0, 100000, OFFER_MONTHLY.price),
        setupHours: clampInteger(input.setupHours, 1, 60, OFFER_SETUP.defaultHours),
        monthlyHours: clampInteger(input.monthlyHours, 1, 100, 4),
        hourlyCost: clampInteger(input.hourlyCost, 0, 1000, 25),
      })
      .returning();

    return NextResponse.json(
      { quote: { ...quote, createdAt: quote.createdAt.toISOString() } },
      { status: 201 },
    );
  } catch (error) {
    console.error("Unable to create quote:", error);
    await registerFailure(key, "create-quote", QUOTE_WINDOW_MS);
    return NextResponse.json({ error: "Le devis n’a pas pu être enregistré." }, { status: 500 });
  }
}
