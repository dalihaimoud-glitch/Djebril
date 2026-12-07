import { integer, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";

export const clientProjects = pgTable("client_projects", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  industry: varchar("industry", { length: 120 }).notNull(),
  website: varchar("website", { length: 255 }),
  objective: varchar("objective", { length: 500 }).notNull(),
  status: varchar("status", { length: 48 }).notNull().default("Brief prêt"),
  seoScore: integer("seo_score").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const studioCredentials = pgTable("studio_credentials", {
  id: serial("id").primaryKey(),
  passwordHash: varchar("password_hash", { length: 255 }),
  resetCodeHash: varchar("reset_code_hash", { length: 255 }),
  // Augmentée à chaque changement de mot de passe : invalide toutes les
  // sessions déjà émises (déconnexion forcée de partout).
  sessionVersion: integer("session_version").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authAttempts = pgTable("auth_attempts", {
  id: serial("id").primaryKey(),
  // Adresse IP de la source, tronquée pour limiter la collecte de données.
  identifier: varchar("identifier", { length: 80 }).notNull(),
  kind: varchar("kind", { length: 24 }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clientQuotes = pgTable("client_quotes", {
  id: serial("id").primaryKey(),
  clientName: varchar("client_name", { length: 160 }).notNull(),
  city: varchar("city", { length: 120 }).notNull().default(""),
  startDate: varchar("start_date", { length: 20 }).notNull().default(""),
  setupPrice: integer("setup_price").notNull().default(700),
  monthlyPrice: integer("monthly_price").notNull().default(200),
  setupHours: integer("setup_hours").notNull().default(12),
  monthlyHours: integer("monthly_hours").notNull().default(4),
  hourlyCost: integer("hourly_cost").notNull().default(25),
  status: varchar("status", { length: 32 }).notNull().default("Envoyé"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clientInvoices = pgTable("client_invoices", {
  id: serial("id").primaryKey(),
  clientName: varchar("client_name", { length: 160 }).notNull(),
  invoiceNumber: varchar("invoice_number", { length: 40 }).notNull().default(""),
  // Acompte, solde ou mensuel : la nature du montant facturé.
  kind: varchar("kind", { length: 24 }).notNull().default("Acompte"),
  amount: integer("amount").notNull().default(0),
  method: varchar("method", { length: 40 }).notNull().default("Virement bancaire"),
  status: varchar("status", { length: 32 }).notNull().default("À émettre"),
  issueDate: varchar("issue_date", { length: 20 }).notNull().default(""),
  dueDate: varchar("due_date", { length: 20 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ClientInvoice = typeof clientInvoices.$inferSelect;
export type NewClientInvoice = typeof clientInvoices.$inferInsert;
export type ClientQuote = typeof clientQuotes.$inferSelect;
export type NewClientQuote = typeof clientQuotes.$inferInsert;
export type ClientProject = typeof clientProjects.$inferSelect;
export type NewClientProject = typeof clientProjects.$inferInsert;
export type StudioCredential = typeof studioCredentials.$inferSelect;
export type AuthAttempt = typeof authAttempts.$inferSelect;
