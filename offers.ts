/**
 * Catalogue d’offres et calculs de rentabilité.
 * Ce fichier est volontairement partagé entre le serveur et l’interface :
 * les montants affichés et ceux enregistrés dans un devis proviennent de la
 * même source.
 */

export const OFFER_SETUP = {
  id: "site-vitrine" as const,
  name: "Site vitrine sur mesure",
  price: 700,
  defaultHours: 12,
  summary:
    "Création complète et mise en ligne d’un site vitrine rapide, rédigé avec le client et préparé pour le référencement local.",
  includes: [
    "Jusqu’à 6 pages (accueil, services, à propos, avis, contact, mentions)",
    "Aide à la rédaction et mise en forme des textes fournis par le client",
    "Intégration des photos et du logo du client",
    "Formulaire de contact, bouton d’appel et lien vers la prise de rendez-vous",
    "Optimisation SEO : titres, descriptions, données structurées et plan du site",
    "Création ou mise à jour de la fiche établissement Google",
    "Installation du suivi de visite et de la Search Console",
    "Adaptation à l’affichage mobile et test de vitesse",
    "Mise en ligne sur le domaine du client",
    "Une session de présentation pour la prise en main",
  ],
  excludes: [
    "Rédaction de tous les contenus sans matière fournie par le client",
    "Shooting photo, logotypes et illustration sur mesure",
    "Boutique en ligne, réservation et espace client",
    "Nom de domaine et abonnement d’hébergement",
    "Traduction du site et versions multilingues",
  ],
};

export const OFFER_MONTHLY = {
  id: "visibilite" as const,
  name: "Accompagnement visibilité",
  price: 200,
  defaultHours: 4,
  summary: "Amélioration continue du référencement et suivi mensuel des résultats.",
  includes: [
    "Vérification technique du site chaque mois",
    "Suivi des recherches et des clics dans la Search Console",
    "Une amélioration de contenu ou de page par mois",
    "Un point de suivi mensuel par téléphone ou visio",
    "Mise à jour des informations de l’établissement (horaires, services)",
  ],
  excludes: [
    "Position garantie dans Google",
    "Publicité payante (Google Ads, réseaux sociaux)",
    "Gestion des avis clients à la place du client",
  ],
};

export type QuoteLine = {
  label: string;
  amount: number;
};

export type QuoteInput = {
  clientName: string;
  city: string;
  startDate: string;
  setupHours: number;
  monthlyHours: number;
  hourlyCost: number;
};

export type QuoteTotals = {
  setupPrice: number;
  monthlyPrice: number;
  setupCost: number;
  monthlyCost: number;
  setupMargin: number;
  monthlyMargin: number;
  setupMarginRate: number;
  monthlyMarginRate: number;
  yearlyRevenuePerClient: number;
  yearlyMarginPerClient: number;
  clientsToTarget: number;
};

function round(value: number) {
  return Math.round(value * 100) / 100;
}

export function computeTotals(input: QuoteInput): QuoteTotals {
  const setupCost = round(OFFER_SETUP.defaultHours * input.hourlyCost);
  const monthlyCost = round(OFFER_MONTHLY.defaultHours * input.hourlyCost);
  const setupMargin = round(OFFER_SETUP.price - setupCost);
  const monthlyMargin = round(OFFER_MONTHLY.price - monthlyCost);

  return {
    setupPrice: OFFER_SETUP.price,
    monthlyPrice: OFFER_MONTHLY.price,
    setupCost,
    monthlyCost,
    setupMargin,
    monthlyMargin,
    setupMarginRate: OFFER_SETUP.price > 0 ? Math.round((setupMargin / OFFER_SETUP.price) * 100) : 0,
    monthlyMarginRate: OFFER_MONTHLY.price > 0 ? Math.round((monthlyMargin / OFFER_MONTHLY.price) * 100) : 0,
    // 700 € une fois + 200 € par mois pendant douze mois.
    yearlyRevenuePerClient: OFFER_SETUP.price + OFFER_MONTHLY.price * 12,
    yearlyMarginPerClient: setupMargin + monthlyMargin * 12,
    clientsToTarget: 6,
  };
}

export function formatEuro(value: number) {
  return `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)} €`;
}

/** Échéancier de la création : 50 % à la signature, 50 % à la mise en ligne. */
export const DEPOSIT_PERCENT = 50;

export function computePaymentSchedule(setupPrice: number) {
  const deposit = Math.round((setupPrice * DEPOSIT_PERCENT) / 100);
  return { depositPercent: DEPOSIT_PERCENT, deposit, balance: setupPrice - deposit };
}

export type InvoiceMethod = "Virement bancaire" | "Lien de paiement" | "Chèque" | "Espèces";

export const INVOICE_METHODS: InvoiceMethod[] = ["Virement bancaire", "Lien de paiement", "Chèque", "Espèces"];

export type InvoiceInput = {
  clientName: string;
  clientAddress: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  sellerName: string;
  sellerSiret: string;
  sellerAddress: string;
  sellerEmail: string;
  vatExempt: boolean;
  method: InvoiceMethod;
};

export type InvoiceLine = {
  label: string;
  amount: number;
};

export function invoiceTotal(lines: InvoiceLine[]) {
  return round(lines.reduce((total, line) => total + line.amount, 0));
}

function invoiceLinesFor(kind: "deposit" | "balance" | "monthly", setupPrice: number) {
  const schedule = computePaymentSchedule(setupPrice);

  if (kind === "deposit") {
    return [{ label: `Acompte ${DEPOSIT_PERCENT}% — création de site vitrine`, amount: schedule.deposit }];
  }
  if (kind === "balance") {
    return [{ label: `Solde ${100 - DEPOSIT_PERCENT}% — mise en ligne du site vitrine`, amount: schedule.balance }];
  }
  return [{ label: "Accompagnement visibilité — forfait mensuel", amount: OFFER_MONTHLY.price }];
}

/**
 * Facture prête à copier. Les mentions obligatoires françaises sont prévues,
 * avec des champs à compléter : numéro séquentiel, SIRET, coordonnées.
 */
export function buildInvoiceText(input: InvoiceInput, lines: InvoiceLine[]) {
  const total = invoiceTotal(lines);
  const seller = input.sellerName || "[Votre nom ou raison sociale]";
  const client = input.clientName || "[Nom du client]";
  const method = input.method || "Virement bancaire";

  return `FACTURE ${input.invoiceNumber || "[numéro séquentiel]"}

ÉMETTEUR
${seller}
${input.sellerAddress || "[Votre adresse]"}
SIRET : ${input.sellerSiret || "[votre SIRET]"}
${input.sellerEmail ? `E-mail : ${input.sellerEmail}\n` : ""}
CLIENT
${client}
${input.clientAddress || "[Adresse du client]"}

Date d’émission : ${input.issueDate || "[date]"}
Date d’échéance : ${input.dueDate || "[date]"}

DÉTAIL
${lines.map((line) => `${line.label} : ${formatEuro(line.amount)}`).join("\n")}
Total hors taxes : ${formatEuro(total)}
${input.vatExempt ? "TVA non applicable, article 293 B du CGI.\n" : "[Taux de TVA et montants TTC à préciser selon votre régime]"}
PAIEMENT
Mode de règlement : ${method}
${method === "Virement bancaire" ? "Coordonnées bancaires (IBAN) : [à compléter]\n" : ""}${method === "Lien de paiement" ? "Lien de paiement sécurisé : [à compléter]\n" : ""}Pénalités de retard : [taux légal à mentionner]
Indemnité forfaitaire pour frais de recouvrement : 40 €.

En réglant cette facture, le client reconnaît avoir accepté le devis associé.`;
}

/** Choix automatique du contenu facturé selon l’étape. */
export function suggestInvoiceLines(kind: "deposit" | "balance" | "monthly", setupPrice: number) {
  return invoiceLinesFor(kind, setupPrice);
}

/** Devis prêt à copier dans un e-mail ou un document PDF. */
export function buildQuoteText(input: QuoteInput, totals: QuoteTotals) {
  const client = input.clientName || "[Nom du client]";
  const city = input.city || "[Ville]";
  const date = input.startDate || "[Date de démarrage]";

  return `DEVIS — ${client}
Ville d’activité : ${city}
Date : ${new Date().toLocaleDateString("fr-FR")}
Démarrage prévu : ${date}

OFFRE 1 — Création de site vitrine : ${formatEuro(totals.setupPrice)}
${OFFER_SETUP.includes.map((line) => `- ${line}`).join("\n")}

Ne sont pas inclus :
${OFFER_SETUP.excludes.map((line) => `- ${line}`).join("\n")}

OFFRE 2 — Accompagnement visibilité : ${formatEuro(totals.monthlyPrice)} par mois
${OFFER_MONTHLY.includes.map((line) => `- ${line}`).join("\n")}

Ne sont pas inclus :
${OFFER_MONTHLY.excludes.map((line) => `- ${line}`).join("\n")}

MODALITÉS
- Offre 1 : 50 % à la signature, 50 % à la mise en ligne.
- Offre 2 : prélèvement mensuel, sans engagement de durée minimale, préavis d’un mois.
- Le client fournit les textes, les photos et le logo ; je les mettrai en forme.
- Le nom de domaine et l’hébergement restent au nom du client.
- Je m’engage sur des actions et des mesures, pas sur un classement précis dans Google.
- Devis valable 30 jours. Montants indiqués hors taxes.

Acceptation du devis :
Nom et fonction : ______________________
Date et signature : ______________________`;
}
