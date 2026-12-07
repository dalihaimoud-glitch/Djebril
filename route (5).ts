import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { clientInvoices } from "@/db/schema";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { INVOICE_METHODS } from "@/lib/offers";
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

const WINDOW_MS = 10 * 60 * 1000;
const MAX_INVOICES = 30;

const ALLOWED_KINDS = ["Acompte", "Solde", "Mensuel"];
const ALLOWED_STATUSES = ["À émettre", "Envoyée", "Payée", "En retard"];

function clampInteger(value: unknown, min: number, max: number, fallback: number) {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.round(parsed), min), max);
}

function pickAllowed(value: unknown, allowed: string[], fallback: string, maxLength: number) {
  const cleaned = sanitizeText(value, maxLength);
  return allowed.includes(cleaned) ? cleaned : fallback;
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
    const invoices = await db.select().from(clientInvoices).orderBy(desc(clientInvoices.createdAt));
    return NextResponse.json({
      invoices: invoices.map((invoice) => ({ ...invoice, createdAt: invoice.createdAt.toISOString() })),
    });
  } catch (error) {
    console.error("Unable to load invoices:", error);
    return NextResponse.json({ error: "Impossible de charger les factures." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return untrustedResponse();

  const denied = await requireSession();
  if (denied) return denied;

  const key = clientIdentifier(request);
  const gate = await checkAttempts(key, "create-invoice", MAX_INVOICES, WINDOW_MS);
  if (gate.blocked) {
    return NextResponse.json({ error: "Trop de factures créées en peu de temps. Réessayez plus tard." }, { status: 429 });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.reason === "too-large" ? tooLargeResponse() : invalidBodyResponse();
  }

  const input = (parsed.data ?? {}) as Record<string, unknown>;
  const clientName = sanitizeText(input.clientName, 160);

  if (!clientName) {
    return NextResponse.json({ error: "Indiquez le nom du client facturé." }, { status: 400 });
  }

  try {
    const [invoice] = await db
      .insert(clientInvoices)
      .values({
        clientName,
        invoiceNumber: sanitizeText(input.invoiceNumber, 40),
        kind: pickAllowed(input.kind, ALLOWED_KINDS, "Acompte", 24),
        amount: clampInteger(input.amount, 0, 100000, 0),
        method: pickAllowed(input.method, INVOICE_METHODS, "Virement bancaire", 40),
        status: pickAllowed(input.status, ALLOWED_STATUSES, "À émettre", 32),
        issueDate: sanitizeText(input.issueDate, 20),
        dueDate: sanitizeText(input.dueDate, 20),
      })
      .returning();

    return NextResponse.json(
      { invoice: { ...invoice, createdAt: invoice.createdAt.toISOString() } },
      { status: 201 },
    );
  } catch (error) {
    console.error("Unable to create invoice:", error);
    await registerFailure(key, "create-invoice", WINDOW_MS);
    return NextResponse.json({ error: "La facture n’a pas pu être enregistrée." }, { status: 500 });
  }
}
