"use client";

import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeEuro,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Clock3,
  FileText,
  Globe2,
  LayoutDashboard,
  Lightbulb,
  LoaderCircle,
  LogOut,
  Menu,
  MoreHorizontal,
  Plus,
  ReceiptText,
  Search,
  Settings2,
  Sparkles,
  Target,
  TrendingUp,
  UsersRound,
  WandSparkles,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  INVOICE_METHODS,
  OFFER_MONTHLY,
  OFFER_SETUP,
  buildInvoiceText,
  buildQuoteText,
  computePaymentSchedule,
  computeTotals,
  formatEuro,
  invoiceTotal,
  suggestInvoiceLines,
  type InvoiceInput,
  type InvoiceLine,
  type InvoiceMethod,
  type QuoteInput,
} from "@/lib/offers";

type View = "overview" | "pricing" | "billing" | "projects" | "seo" | "briefs" | "clients";

type Project = {
  id: number;
  name: string;
  industry: string;
  website: string | null;
  objective: string;
  status: string;
  seoScore: number;
  createdAt?: string;
};

type ProjectForm = {
  name: string;
  industry: string;
  website: string;
  objective: string;
};

type ClientInvoice = {
  id: number;
  clientName: string;
  invoiceNumber: string;
  kind: string;
  amount: number;
  method: string;
  status: string;
  issueDate: string;
  dueDate: string;
  createdAt?: string;
};

type InvoiceKind = "deposit" | "balance" | "monthly";

type ClientQuote = {
  id: number;
  clientName: string;
  city: string;
  startDate: string;
  setupPrice: number;
  monthlyPrice: number;
  setupHours: number;
  monthlyHours: number;
  hourlyCost: number;
  status: string;
  createdAt?: string;
};

type ToastMessage = {
  title: string;
  description: string;
};

const demoProjects: Project[] = [
  {
    id: -1,
    name: "Maison Lenoir",
    industry: "Décoration & maison",
    website: "maisonlenoir.fr",
    objective: "Générer des demandes de devis",
    status: "En ligne",
    seoScore: 94,
  },
  {
    id: -2,
    name: "Épure Architecture",
    industry: "Architecture",
    website: "epure-architecture.fr",
    objective: "Obtenir des appels découverte",
    status: "À optimiser",
    seoScore: 76,
  },
  {
    id: -3,
    name: "Atelier Botanique",
    industry: "Fleuriste",
    website: "atelierbotanique.fr",
    objective: "Développer les commandes locales",
    status: "En ligne",
    seoScore: 88,
  },
  {
    id: -4,
    name: "Cabinet Delaunay",
    industry: "Conseil & expertise",
    website: "cabinet-delaunay.fr",
    objective: "Renforcer la présence locale",
    status: "En cours",
    seoScore: 63,
  },
];

const navigation = [
  { id: "overview" as const, label: "Vue d’ensemble", icon: LayoutDashboard },
  { id: "pricing" as const, label: "Offres & devis", icon: BadgeEuro },
  { id: "billing" as const, label: "Facturation", icon: ReceiptText },
  { id: "projects" as const, label: "Mes projets", icon: BriefcaseBusiness },
  { id: "seo" as const, label: "SEO & visibilité", icon: TrendingUp },
  { id: "briefs" as const, label: "Briefs IA", icon: WandSparkles },
  { id: "clients" as const, label: "Clients", icon: UsersRound },
];

const emptyForm: ProjectForm = {
  name: "",
  industry: "",
  website: "",
  objective: "",
};

const starterPlan = [
  { title: "Choisir votre spécialité", detail: "Ex. artisans, restaurants ou professions libérales", done: true },
  { title: "Créer une offre simple", detail: "Site vitrine + SEO local + suivi mensuel", done: true },
  { title: "Signer votre premier client", detail: "Commencez avec votre réseau et un cas concret", done: false },
  { title: "Mesurer et optimiser", detail: "Search Console, contenus utiles et conversions", done: false },
];

function buildPrompt(project: Project) {
  return `Agis comme un stratège web, un UX designer et un consultant SEO local.\n\nCONTEXTE CLIENT\n- Entreprise : ${project.name}\n- Secteur : ${project.industry}\n- Site actuel : ${project.website || "aucun, le site est à créer"}\n- Objectif commercial : ${project.objective}\n\nMISSION\n1. Propose une arborescence de site vitrine de 5 pages maximum, pensée pour convertir.\n2. Décris une direction artistique cohérente avec ce secteur et ce public.\n3. Rédige une proposition de page d’accueil (titre H1, sous-titre, bénéfices, preuve, appel à l’action).\n4. Donne 10 mots-clés locaux réalistes et le type de page à créer pour chacun.\n5. Prépare un plan de contenu SEO sur 3 mois et une liste de vérifications techniques.\n\nCONSIGNES\nReste concret, distingue les hypothèses des faits et n’invente ni avis clients, ni certifications, ni résultats. Demande les informations manquantes avant de rédiger des promesses commerciales.`;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function getScoreColor(score: number) {
  if (score >= 85) return "score-good";
  if (score >= 70) return "score-mid";
  return "score-low";
}

export default function HomePage() {
  const router = useRouter();
  const [activeView, setActiveView] = useState<View>("overview");
  const [projects, setProjects] = useState<Project[]>(demoProjects);
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("Tous");
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [form, setForm] = useState<ProjectForm>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [generatedBrief, setGeneratedBrief] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [quotes, setQuotes] = useState<ClientQuote[]>([]);
  const [quoteForm, setQuoteForm] = useState<QuoteInput>({
    clientName: "",
    city: "",
    startDate: "",
    setupHours: OFFER_SETUP.defaultHours,
    monthlyHours: OFFER_MONTHLY.defaultHours,
    hourlyCost: 25,
  });
  const [generatedQuote, setGeneratedQuote] = useState("");
  const [isSavingQuote, setIsSavingQuote] = useState(false);
  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [invoiceKind, setInvoiceKind] = useState<InvoiceKind>("deposit");
  const [invoiceMethod, setInvoiceMethod] = useState<InvoiceMethod>("Virement bancaire");
  const [invoiceForm, setInvoiceForm] = useState<InvoiceInput>({
    clientName: "",
    clientAddress: "",
    invoiceNumber: `F-${new Date().getFullYear()}-001`,
    issueDate: new Date().toLocaleDateString("fr-FR"),
    dueDate: "",
    sellerName: "",
    sellerSiret: "",
    sellerAddress: "",
    sellerEmail: "",
    vatExempt: true,
    method: "Virement bancaire",
  });
  const [generatedInvoice, setGeneratedInvoice] = useState("");
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProjects() {
      try {
        const response = await fetch("/api/projects", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { projects?: Project[] };
        if (active && data.projects && data.projects.length > 0) {
          setProjects(data.projects);
        }
      } catch {
        // Les exemples locaux gardent le tableau de bord utilisable si la base est momentanément indisponible.
      }
    }

    void loadProjects();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadQuotes() {
      try {
        const response = await fetch("/api/quotes", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { quotes?: ClientQuote[] };
        if (active && data.quotes) setQuotes(data.quotes);
      } catch {
        // Les devis restent calculables localement si la base est indisponible.
      }
    }

    void loadQuotes();
    return () => {
      active = false;
    };
  }, []);

  const quoteTotals = useMemo(() => computeTotals(quoteForm), [quoteForm]);

  useEffect(() => {
    let active = true;

    async function loadInvoices() {
      try {
        const response = await fetch("/api/invoices", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { invoices?: ClientInvoice[] };
        if (active && data.invoices) setInvoices(data.invoices);
      } catch {
        // La facture reste générable localement même si la base est indisponible.
      }
    }

    void loadInvoices();
    return () => {
      active = false;
    };
  }, []);

  const invoiceLines = useMemo<InvoiceLine[]>(
    () => suggestInvoiceLines(invoiceKind, OFFER_SETUP.price),
    [invoiceKind],
  );

  const invoiceTotals = useMemo(() => {
    const paid = invoices.filter((invoice) => invoice.status === "Payée").reduce((sum, invoice) => sum + invoice.amount, 0);
    const pending = invoices
      .filter((invoice) => invoice.status === "Envoyée" || invoice.status === "À émettre")
      .reduce((sum, invoice) => sum + invoice.amount, 0);
    const late = invoices.filter((invoice) => invoice.status === "En retard").reduce((sum, invoice) => sum + invoice.amount, 0);
    return { paid, pending, late, recurring: OFFER_MONTHLY.price * invoices.filter((invoice) => invoice.kind === "Mensuel" && invoice.status !== "Refusée").length };
  }, [invoices]);

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("fr");
    return projects.filter((project) => {
      const matchesQuery =
        !query ||
        project.name.toLocaleLowerCase("fr").includes(query) ||
        project.industry.toLocaleLowerCase("fr").includes(query) ||
        (project.website || "").toLocaleLowerCase("fr").includes(query);
      const matchesFilter = projectFilter === "Tous" || project.status === projectFilter;
      return matchesQuery && matchesFilter;
    });
  }, [projects, projectFilter, searchQuery]);

  const onlineCount = projects.filter((project) => project.status === "En ligne").length;
  const averageScore = projects.length
    ? Math.round(projects.reduce((total, project) => total + project.seoScore, 0) / projects.length)
    : 0;

  const notify = (title: string, description: string) => {
    setToast({ title, description });
    window.setTimeout(() => setToast(null), 4200);
  };

  const handleCreateProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json()) as { project?: Project; error?: string };
      if (!response.ok || !data.project) {
        throw new Error(data.error || "Le projet n’a pas pu être enregistré.");
      }

      setProjects((current) => [data.project!, ...current.filter((project) => project.id !== data.project!.id)]);
      setGeneratedBrief(buildPrompt(data.project));
      setForm(emptyForm);
      setCreateOpen(false);
      setActiveView("briefs");
      notify("Projet créé", "Votre brief de départ est prêt à être personnalisé et copié.");
    } catch (error) {
      notify(
        "Impossible d’enregistrer le projet",
        error instanceof Error ? error.message : "Réessayez dans un instant.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const copyBrief = async () => {
    if (!generatedBrief) return;
    try {
      await navigator.clipboard.writeText(generatedBrief);
      notify("Brief copié", "Vous pouvez maintenant le coller dans votre outil d’IA.");
    } catch {
      notify("Copie indisponible", "Sélectionnez le texte du brief pour le copier manuellement.");
    }
  };

  const generateQuote = () => {
    if (!quoteForm.clientName.trim()) {
      notify("Nom du client requis", "Indiquez à qui vous envoyez ce devis avant de le générer.");
      return;
    }
    setGeneratedQuote(buildQuoteText(quoteForm, quoteTotals));
    notify("Devis généré", "Vérifiez le périmètre et les montants avant de l’envoyer.");
  };

  const copyQuote = async () => {
    if (!generatedQuote) return;
    try {
      await navigator.clipboard.writeText(generatedQuote);
      notify("Devis copié", "Collez-le dans votre e-mail ou votre document.");
    } catch {
      notify("Copie indisponible", "Sélectionnez le texte du devis pour le copier manuellement.");
    }
  };

  const buildInvoice = () => {
    if (!invoiceForm.clientName.trim()) {
      notify("Client requis", "Indiquez le nom du client à facturer.");
      return;
    }
    setGeneratedInvoice(buildInvoiceText({ ...invoiceForm, method: invoiceMethod }, invoiceLines));
    notify("Facture préparée", "Complétez vos coordonnées et vérifiez les mentions avant l’envoi.");
  };

  const copyInvoice = async () => {
    if (!generatedInvoice) return;
    try {
      await navigator.clipboard.writeText(generatedInvoice);
      notify("Facture copiée", "Collez-la dans votre document ou votre e-mail.");
    } catch {
      notify("Copie indisponible", "Sélectionnez le texte de la facture pour le copier.");
    }
  };

  const saveInvoice = async () => {
    if (!invoiceForm.clientName.trim()) {
      notify("Client requis", "Indiquez le nom du client facturé.");
      return;
    }

    setIsSavingInvoice(true);
    try {
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: invoiceForm.clientName,
          invoiceNumber: invoiceForm.invoiceNumber,
          kind: invoiceKind === "deposit" ? "Acompte" : invoiceKind === "balance" ? "Solde" : "Mensuel",
          amount: invoiceTotal(invoiceLines),
          method: invoiceMethod,
          status: "Envoyée",
          issueDate: invoiceForm.issueDate,
          dueDate: invoiceForm.dueDate,
        }),
      });
      const data = (await response.json()) as { invoice?: ClientInvoice; error?: string };
      if (!response.ok || !data.invoice) {
        throw new Error(data.error || "La facture n’a pas pu être enregistrée.");
      }

      setInvoices((current) => [data.invoice!, ...current]);
      notify("Facture enregistrée", "Le suivi de paiement est à jour.");
    } catch (error) {
      notify("Enregistrement impossible", error instanceof Error ? error.message : "Réessayez dans un instant.");
    } finally {
      setIsSavingInvoice(false);
    }
  };

  const nextInvoiceNumber = () => {
    const year = new Date().getFullYear();
    const existing = invoices.filter((invoice) => invoice.invoiceNumber.includes(String(year)));
    setInvoiceForm({ ...invoiceForm, invoiceNumber: `F-${year}-${String(existing.length + 1).padStart(3, "0")}` });
    notify("Numéro suivant", "Pensez à garder une numérotation chronologique et sans trou.");
  };

  const saveQuote = async () => {
    if (!quoteForm.clientName.trim()) {
      notify("Nom du client requis", "Indiquez le nom du client pour enregistrer le devis.");
      return;
    }

    setIsSavingQuote(true);
    try {
      const response = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: quoteForm.clientName,
          city: quoteForm.city,
          startDate: quoteForm.startDate,
          setupPrice: quoteTotals.setupPrice,
          monthlyPrice: quoteTotals.monthlyPrice,
          setupHours: quoteForm.setupHours,
          monthlyHours: quoteForm.monthlyHours,
          hourlyCost: quoteForm.hourlyCost,
          status: "Envoyé",
        }),
      });
      const data = (await response.json()) as { quote?: ClientQuote; error?: string };
      if (!response.ok || !data.quote) {
        throw new Error(data.error || "Le devis n’a pas pu être enregistré.");
      }

      setQuotes((current) => [data.quote!, ...current]);
      notify("Devis enregistré", `Suivi de ${quoteForm.clientName} ajouté à votre liste.`);
    } catch (error) {
      notify("Enregistrement impossible", error instanceof Error ? error.message : "Réessayez dans un instant.");
    } finally {
      setIsSavingQuote(false);
    }
  };

  const switchView = (view: View) => {
    setActiveView(view);
    setMobileOpen(false);
    setSearchQuery("");
    setProjectFilter("Tous");
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setNotificationOpen(false);
      setMobileOpen(false);
      router.replace("/connexion");
      router.refresh();
    }
  };

  const viewLabels: Record<View, { eyebrow: string; title: string; description: string }> = {
    overview: {
      eyebrow: "VOTRE STUDIO EN UN COUP D’ŒIL",
      title: "Bonjour Marie, on construit quoi aujourd’hui ?",
      description: "Vos projets web, vos briefs IA et les prochaines étapes pour faire grandir votre activité.",
    },
    pricing: {
      eyebrow: "VOS OFFRES ET VOS PRIX",
      title: "700 € pour la création, 200 € par mois pour la visibilité.",
      description: "Vérifiez la rentabilité de vos tarifs et générez un devis prêt à envoyer au client.",
    },
    billing: {
      eyebrow: "ENCAISSEMENT ET SUIVI",
      title: "Facturez proprement, encaissez à temps.",
      description: "Choisissez votre mode de paiement, générez la facture et suivez ce qui est payé.",
    },
    projects: {
      eyebrow: "PORTFOLIO CLIENTS",
      title: "Tous vos projets au même endroit.",
      description: "Gardez le fil entre le brief, la mise en ligne et les optimisations SEO.",
    },
    seo: {
      eyebrow: "VISIBILITÉ & ACQUISITION",
      title: "Le SEO se construit, pas à pas.",
      description: "Une méthode simple pour rendre les sites de vos clients plus faciles à trouver.",
    },
    briefs: {
      eyebrow: "VOTRE ASSISTANT DE PRODUCTION",
      title: "Un bon site commence par un bon brief.",
      description: "Préparez un prompt complet pour cadrer la structure, les contenus et le SEO d’un site.",
    },
    clients: {
      eyebrow: "RELATION CLIENT",
      title: "Les entreprises que vous accompagnez.",
      description: "Chaque fiche projet vous aide à garder en tête le secteur, le besoin et l’objectif client.",
    },
  };

  const currentView = viewLabels[activeView];

  return (
    <main className="studio-shell">
      <button
        aria-label="Fermer le menu"
        className={`sidebar-scrim ${mobileOpen ? "sidebar-scrim-visible" : ""}`}
        onClick={() => setMobileOpen(false)}
        type="button"
      />
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><span /></div>
          <div className="brand-name">studio<span>clair</span></div>
          <button aria-label="Fermer le menu" className="icon-button sidebar-close" onClick={() => setMobileOpen(false)} type="button">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-avatar">MC</div>
          <div className="workspace-copy"><span>Votre espace</span><strong>Studio de Marie</strong></div>
          <ChevronDown size={15} />
        </div>

        <p className="sidebar-label">MENU PRINCIPAL</p>
        <nav className="side-navigation" aria-label="Navigation principale">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <button
                aria-current={activeView === item.id ? "page" : undefined}
                className={`nav-item ${activeView === item.id ? "nav-item-active" : ""}`}
                key={item.id}
                onClick={() => switchView(item.id)}
                type="button"
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {item.id === "projects" && <span className="nav-count">{projects.length.toString().padStart(2, "0")}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-divider" />
        <p className="sidebar-label">VOTRE PLAN DE LANCEMENT</p>
        <div className="sidebar-roadmap">
          <div className="roadmap-topline"><span>Les bases du studio</span><span>2 / 4</span></div>
          <div className="roadmap-progress"><span /></div>
          <p>Un pas après l’autre. Votre première offre se construit ici.</p>
          <button className="text-link sidebar-plan-link" onClick={() => switchView("seo")} type="button">
            Voir la méthode <ArrowRight size={14} />
          </button>
        </div>

        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => notify("Centre d’aide", "Votre guide de démarrage est disponible dans la feuille de route.")} type="button">
            <CircleHelp size={18} strokeWidth={1.8} /><span>Centre d’aide</span>
          </button>
          <button className="nav-item" onClick={() => notify("Réglages", "La gestion des réglages de compte arrive bientôt.")} type="button">
            <Settings2 size={18} strokeWidth={1.8} /><span>Réglages</span>
          </button>
          <button className="nav-item logout-button" onClick={handleLogout} type="button">
            <LogOut size={18} strokeWidth={1.8} /><span>Se déconnecter</span>
          </button>
          <div className="profile-card">
            <div className="profile-avatar">MC</div>
            <div className="profile-copy"><strong>Marie Caron</strong><span>Fondatrice</span></div>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><div className="brand-mark"><span /></div><span>studio<span>clair</span></span></div>
          <button aria-label="Ouvrir le menu" className="icon-button mobile-menu-button" onClick={() => setMobileOpen(true)} type="button">
            <Menu size={20} />
          </button>
          <div className="breadcrumb"><span>Mon espace</span><ChevronRight size={14} /><strong>{navigation.find((item) => item.id === activeView)?.label}</strong></div>
          <div className="topbar-actions">
            <label className="global-search">
              <Search size={16} />
              <input aria-label="Rechercher un projet" onChange={(event) => setSearchQuery(event.target.value)} placeholder="Rechercher…" value={searchQuery} />
              <kbd>⌘ K</kbd>
            </label>
            <div className="notification-wrap">
              <button aria-label="Notifications" className="icon-button notification-button" onClick={() => setNotificationOpen((open) => !open)} type="button">
                <Bell size={18} />
                <span className="notification-dot" />
              </button>
              {notificationOpen && (
                <div className="notification-popover">
                  <div className="popover-heading"><strong>À garder en tête</strong><button aria-label="Fermer" onClick={() => setNotificationOpen(false)} type="button"><X size={15} /></button></div>
                  <div className="notification-entry"><span className="notification-icon"><Lightbulb size={16} /></span><p><strong>Astuce SEO</strong><span>Vérifiez que chaque page importante répond à une recherche précise.</span></p></div>
                  <div className="notification-entry"><span className="notification-icon"><ClipboardCheck size={16} /></span><p><strong>Prochaine étape</strong><span>Formalisez votre offre avant de démarcher vos premiers clients.</span></p></div>
                </div>
              )}
            </div>
            <div className="topbar-divider" />
            <div className="topbar-profile"><div className="profile-avatar small-avatar">MC</div><ChevronDown size={15} /></div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading-row">
            <div className="page-heading-copy">
              <div className="eyebrow"><span className="eyebrow-dot" />{currentView.eyebrow}</div>
              <h1>{currentView.title}</h1>
              <p>{currentView.description}</p>
            </div>
            <button className="primary-button heading-button" onClick={() => setCreateOpen(true)} type="button">
              <Plus size={17} strokeWidth={2.4} /> Nouveau projet
            </button>
          </div>

          {activeView === "overview" && (
            <>
              <section className="welcome-banner">
                <div className="welcome-decoration decoration-one" /><div className="welcome-decoration decoration-two" />
                <div className="welcome-content">
                  <div className="welcome-label"><Sparkles size={14} /> LE STUDIO WEB AUGMENTÉ</div>
                  <h2>Du premier brief à la<br className="desktop-break" /> première place, <em>ensemble.</em></h2>
                  <p>Utilisez l’IA pour accélérer la production. Gardez votre expertise humaine pour la stratégie, la qualité et les résultats.</p>
                  <div className="welcome-actions">
                    <button className="banner-button" onClick={() => setCreateOpen(true)} type="button">Créer un projet <ArrowRight size={16} /></button>
                    <button className="banner-text-button" onClick={() => switchView("seo")} type="button">Découvrir la méthode</button>
                  </div>
                </div>
                <div className="welcome-visual" aria-hidden="true">
                  <div className="orbit orbit-outer" /><div className="orbit orbit-inner" />
                  <div className="visual-card visual-card-main"><div className="visual-card-top"><span className="visual-live"><i /> STRATÉGIE EN COURS</span><MoreHorizontal size={16} /></div><div className="visual-bars"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div><div className="visual-card-caption"><span>Visibilité organique</span><strong>+32,8% <ArrowUpRight size={14} /></strong></div></div>
                  <div className="visual-floating visual-floating-top"><span className="floating-icon"><WandSparkles size={15} /></span><span>Brief IA<br /><strong>prêt à créer</strong></span><CheckCircle2 size={17} /></div>
                  <div className="visual-floating visual-floating-bottom"><Globe2 size={16} /><span>Site optimisé<br /><strong>pour Google</strong></span></div>
                </div>
              </section>

              <div className="section-title-row stats-title-row"><div><h2>Votre activité en un regard</h2><p>Les indicateurs de votre espace de travail.</p></div><span className="sample-note"><span /> Vos projets et exemples</span></div>
              <section className="stats-grid" aria-label="Indicateurs de votre activité">
                <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-green"><Globe2 size={17} /></span><span className="stat-trend"><ArrowUpRight size={13} /> En suivi</span></div><div className="stat-value">{projects.length.toString().padStart(2, "0")}</div><div className="stat-label">Projets clients</div><div className="stat-footer"><span>{onlineCount} sites en ligne</span><div className="mini-avatars"><i>ML</i><i>ÉA</i><i>AB</i><b>+{Math.max(projects.length - 3, 1)}</b></div></div></article>
                <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-lilac"><Target size={17} /></span><span className="stat-context">Indicateur de départ</span></div><div className="stat-value">{averageScore}<small>/100</small></div><div className="stat-label">Score SEO moyen</div><div className="stat-footer"><span>À confirmer avec un vrai audit</span><span className="stat-arrow"><ArrowUpRight size={15} /></span></div></article>
                <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-amber"><Search size={17} /></span><span className="stat-context">Pour vos clients</span></div><div className="stat-value">{projects.length * 5}<small> idées</small></div><div className="stat-label">Pistes de mots-clés</div><div className="stat-footer"><span>À valider selon la recherche</span><span className="stat-arrow"><ArrowUpRight size={15} /></span></div></article>
                <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon-blue"><ClipboardCheck size={17} /></span><span className="stat-context">Prochaine étape</span></div><div className="stat-value">02</div><div className="stat-label">Actions à planifier</div><div className="stat-footer"><span>Offre & premier client</span><span className="stat-arrow"><ArrowUpRight size={15} /></span></div></article>
              </section>

              <div className="dashboard-columns">
                <section className="panel projects-panel">
                  <div className="panel-heading"><div><div className="panel-title-line"><h2>Projets récents</h2><span className="soft-count">{projects.length}</span></div><p>Gardez une vue claire sur chaque site.</p></div><button className="subtle-link" onClick={() => switchView("projects")} type="button">Tous les projets <ArrowRight size={14} /></button></div>
                  <ProjectTable projects={filteredProjects.slice(0, 4)} onSelect={() => switchView("projects")} />
                  {filteredProjects.length === 0 && <div className="empty-state small-empty">Aucun projet ne correspond à cette recherche.</div>}
                  <button className="mobile-view-all" onClick={() => switchView("projects")} type="button">Voir tous les projets <ArrowRight size={15} /></button>
                </section>

                <div className="right-column">
                  <section className="panel roadmap-card">
                    <div className="panel-heading compact-heading"><div><span className="mini-kicker"><span className="mini-kicker-line" /> LES PROCHAINES ÉTAPES</span><h2>Votre feuille de route</h2></div><button aria-label="Voir la méthode SEO" className="icon-button light-icon-button" onClick={() => switchView("seo")} type="button"><ArrowUpRight size={17} /></button></div>
                    <div className="roadmap-list">{starterPlan.map((step, index) => <div className={`roadmap-step ${step.done ? "roadmap-step-done" : ""}`} key={step.title}><span className="step-marker">{step.done ? <Check size={13} /> : String(index + 1).padStart(2, "0")}</span><div><strong>{step.title}</strong><span>{step.detail}</span></div></div>)}</div>
                    <div className="roadmap-footer"><span><span className="footer-status-dot" /> En progression</span><button className="text-link" onClick={() => switchView("seo")} type="button">Voir les étapes <ArrowRight size={14} /></button></div>
                  </section>

                  <section className="tip-card"><span className="tip-icon"><Lightbulb size={17} /></span><div><span className="tip-label">LE CONSEIL DU STUDIO</span><p>Vendez un résultat utile, pas seulement des pages. Par exemple : plus de demandes de devis grâce à un site rapide et visible localement.</p></div><ArrowUpRight className="tip-arrow" size={16} /></section>
                </div>
              </div>
              <div className="dashboard-footnote"><span className="footnote-dot" /> Les indicateurs SEO affichés ici sont des exemples de départ, pas des données mesurées sur les sites.</div>
            </>
          )}

          {activeView === "pricing" && (
            <div className="pricing-page">
              <div className="pricing-hero">
                <span className="mini-kicker"><span className="mini-kicker-line" /> VOTRE MODÈLE ÉCONOMIQUE</span>
                <h2>Une offre une fois, un accompagnement chaque mois.</h2>
                <p>
                  La création fait entrer le client, l’accompagnement fait vivre le studio. Ensemble :{" "}
                  <strong>{formatEuro(quoteTotals.yearlyRevenuePerClient)} par client et par an</strong>.
                </p>
                <div className="pricing-hero-lines">
                  <div><span className="pricing-hero-amount">{formatEuro(quoteTotals.setupPrice)}</span><span>une fois — création du site</span></div>
                  <div><span className="pricing-hero-amount">{formatEuro(quoteTotals.monthlyPrice)}<i>/mois</i></span><span>accompagnement visibilité</span></div>
                </div>
              </div>

              <div className="pricing-cards">
                <article className="pricing-card">
                  <div className="pricing-card-head"><span className="pricing-tag">OFFRE 1 — UNE FOIS</span><h3>{OFFER_SETUP.name}</h3></div>
                  <div className="pricing-card-price">{formatEuro(quoteTotals.setupPrice)}</div>
                  <p className="pricing-card-summary">{OFFER_SETUP.summary}</p>
                  <div className="pricing-list-title">Inclus</div>
                  <ul className="pricing-list">{OFFER_SETUP.includes.map((item) => <li key={item}><Check size={13} /> {item}</li>)}</ul>
                  <div className="pricing-list-title">Non inclus</div>
                  <ul className="pricing-list pricing-list-muted">{OFFER_SETUP.excludes.map((item) => <li key={item}><X size={13} /> {item}</li>)}</ul>
                </article>

                <article className="pricing-card pricing-card-highlight">
                  <div className="pricing-card-head"><span className="pricing-tag pricing-tag-live">OFFRE 2 — MENSUELLE</span><h3>{OFFER_MONTHLY.name}</h3></div>
                  <div className="pricing-card-price">{formatEuro(quoteTotals.monthlyPrice)}<small>/mois</small></div>
                  <p className="pricing-card-summary">{OFFER_MONTHLY.summary}</p>
                  <div className="pricing-list-title">Inclus</div>
                  <ul className="pricing-list">{OFFER_MONTHLY.includes.map((item) => <li key={item}><Check size={13} /> {item}</li>)}</ul>
                  <div className="pricing-list-title">Non inclus</div>
                  <ul className="pricing-list pricing-list-muted">{OFFER_MONTHLY.excludes.map((item) => <li key={item}><X size={13} /> {item}</li>)}</ul>
                </article>
              </div>

              <div className="pricing-columns">
                <section className="panel pricing-margin-panel">
                  <div className="panel-heading"><div><div className="panel-title-line"><h2>Votre rentabilité réelle</h2></div><p>Votre temps est votre principal coût : ajustez-le pour voir ce qu’il vous reste.</p></div><span className="score-pilot-tag"><Clock3 size={14} /> Calcul local</span></div>
                  <div className="pricing-inputs">
                    <label>Heures pour créer le site<input inputMode="numeric" max={60} min={1} onChange={(event) => setQuoteForm({ ...quoteForm, setupHours: Number(event.target.value) || OFFER_SETUP.defaultHours })} type="number" value={quoteForm.setupHours} /></label>
                    <label>Heures par mois (suivi)<input inputMode="numeric" max={100} min={1} onChange={(event) => setQuoteForm({ ...quoteForm, monthlyHours: Number(event.target.value) || OFFER_MONTHLY.defaultHours })} type="number" value={quoteForm.monthlyHours} /></label>
                    <label>Votre coût horaire (€)<input inputMode="numeric" max={1000} min={0} onChange={(event) => setQuoteForm({ ...quoteForm, hourlyCost: Number(event.target.value) || 0 })} type="number" value={quoteForm.hourlyCost} /></label>
                  </div>
                  <div className="pricing-margin-grid">
                    <div className="pricing-margin-cell"><span>Création — coût</span><strong>{formatEuro(quoteTotals.setupCost)}</strong><em>{quoteForm.setupHours} h de travail</em></div>
                    <div className="pricing-margin-cell"><span>Création — reste</span><strong>{formatEuro(quoteTotals.setupMargin)}</strong><em>marge {quoteTotals.setupMarginRate}%</em></div>
                    <div className="pricing-margin-cell"><span>Mensuel — coût</span><strong>{formatEuro(quoteTotals.monthlyCost)}</strong><em>{quoteForm.monthlyHours} h par mois</em></div>
                    <div className="pricing-margin-cell"><span>Mensuel — reste</span><strong>{formatEuro(quoteTotals.monthlyMargin)}</strong><em>marge {quoteTotals.monthlyMarginRate}% par mois</em></div>
                  </div>
                  <div className="pricing-annual">
                    <div><span>Chiffre d’affaires par client sur un an</span><strong>{formatEuro(quoteTotals.yearlyRevenuePerClient)}</strong></div>
                    <div><span>Il vous reste, après votre temps</span><strong>{formatEuro(quoteTotals.yearlyMarginPerClient)}</strong></div>
                    <div><span>Objectif de clients simultanés</span><strong>{quoteTotals.clientsToTarget}</strong></div>
                  </div>
                  {quoteTotals.setupMarginRate < 30 && (
                    <div className="pricing-warning"><Lightbulb size={15} /><span>La marge de création passe sous 30 %. À ce prix, tenez le nombre d’heures annoncé ou réduisez le périmètre : c’est l’offre mensuelle qui fait vivre le studio sur la durée.</span></div>
                  )}
                </section>

                <section className="panel pricing-quote-panel">
                  <div className="panel-heading"><div><div className="panel-title-line"><h2>Générer un devis</h2></div><p>Un document clair protège les deux parties : périmètre, limites et modalités.</p></div></div>
                  <div className="pricing-quote-fields">
                    <label>Nom du client<input maxLength={160} onChange={(event) => setQuoteForm({ ...quoteForm, clientName: event.target.value })} placeholder="Ex. Boulangerie Martin" value={quoteForm.clientName} /></label>
                    <div className="pricing-two-fields">
                      <label>Ville<input maxLength={120} onChange={(event) => setQuoteForm({ ...quoteForm, city: event.target.value })} placeholder="Ex. Nantes" value={quoteForm.city} /></label>
                      <label>Démarrage<input maxLength={20} onChange={(event) => setQuoteForm({ ...quoteForm, startDate: event.target.value })} placeholder="Ex. mars 2026" value={quoteForm.startDate} /></label>
                    </div>
                  </div>
                  <div className="pricing-quote-actions">
                    <button className="primary-button compact-primary" onClick={generateQuote} type="button"><WandSparkles size={15} /> Générer le devis</button>
                    {generatedQuote && <button className="secondary-button" onClick={copyQuote} type="button"><ClipboardCheck size={15} /> Copier</button>}
                    {generatedQuote && <button className="secondary-button" disabled={isSavingQuote} onClick={saveQuote} type="button">{isSavingQuote ? "Enregistrement…" : "Enregistrer le suivi"}</button>}
                  </div>
                  {generatedQuote && <pre className="pricing-quote-output">{generatedQuote}</pre>}
                  <div className="pricing-quote-note"><Lightbulb size={15} /><span>Montants indiqués hors taxes : vérifiez votre régime de TVA et vos obligations avant d’envoyer ce devis à un client.</span></div>
                </section>
              </div>

              <section className="panel full-panel">
                <div className="panel-heading"><div><div className="panel-title-line"><h2>Suivi de vos devis</h2><span className="soft-count">{quotes.length}</span></div><p>Retrouvez les offres envoyées et leur statut.</p></div></div>
                {quotes.length === 0 ? (
                  <div className="empty-state"><span className="empty-icon"><BadgeEuro size={20} /></span><strong>Aucun devis enregistré</strong><p>Générez un devis ci-dessus puis enregistrez-le pour suivre vos propositions.</p></div>
                ) : (
                  <div className="project-table-wrap"><table className="project-table"><thead><tr><th>CLIENT</th><th>CRÉATION</th><th>MENSUEL</th><th>STATUT</th><th>GÉNÉRÉ LE</th></tr></thead><tbody>{quotes.map((quote) => <tr key={quote.id}><td><div className="table-client"><div className={`client-logo client-color-${quote.id % 4}`}>{getInitials(quote.clientName)}</div><div><strong>{quote.clientName}</strong><span>{quote.city || "Ville à préciser"}</span></div></div></td><td>{formatEuro(quote.setupPrice)}</td><td>{formatEuro(quote.monthlyPrice)}<span className="quote-monthly"> /mois</span></td><td><span className="status-pill status-progress"><i />{quote.status}</span></td><td>{quote.createdAt ? new Date(quote.createdAt).toLocaleDateString("fr-FR") : "—"}</td></tr>)}</tbody></table></div>
                )}
              </section>
            </div>
          )}

          {activeView === "billing" && (
            <div className="billing-page">
              <div className="billing-summary">
                <div className="panel billing-summary-card"><span className="stat-icon stat-icon-green"><ReceiptText size={17} /></span><strong>{formatEuro(invoiceTotals.paid)}</strong><span>encaissé</span></div>
                <div className="panel billing-summary-card"><span className="stat-icon stat-icon-amber"><Clock3 size={17} /></span><strong>{formatEuro(invoiceTotals.pending)}</strong><span>en attente</span></div>
                <div className="panel billing-summary-card"><span className="stat-icon stat-icon-blue"><TrendingUp size={17} /></span><strong>{formatEuro(invoiceTotals.recurring)}</strong><span>mensuel suivi</span></div>
                <div className="billing-note"><span className="tip-icon"><Lightbulb size={17} /></span><div><strong>Règle à retenir</strong><p>Sépare toujours la création de l’accompagnement : deux factures distinctes facilitent les relances et les remboursements si un client s’arrête en cours de route.</p></div></div>
              </div>

              <div className="billing-columns">
                <section className="panel">
                  <div className="panel-heading"><div><div className="panel-title-line"><h2>Comment encaisser</h2></div><p>Deux familles de solutions : le paiement direct et le paiement en ligne.</p></div></div>
                  <div className="billing-options">
                    <article className="billing-option">
                      <span className="billing-option-tag">RECOMMANDÉ POUR DÉBUTER</span>
                      <h3>Paiement direct</h3>
                      <p>Vous émettez une facture, le client règle par virement. Aucun frais, aucun intermédiaire.</p>
                      <ul>
                        <li><Check size={13} /> Virement bancaire : le plus simple, aucun coût</li>
                        <li><Check size={13} /> Chèque : possible, mais encaissement plus lent</li>
                        <li><Check size={13} /> Espèces : à éviter au-delà d’un petit montant</li>
                      </ul>
                      <span className="billing-option-note">Demander 50 % avant de travailler sécurise votre temps.</span>
                    </article>
                    <article className="billing-option">
                      <span className="billing-option-tag">PRATIQUE POUR LE MENSUEL</span>
                      <h3>Paiement en ligne</h3>
                      <p>Un service de paiement envoie un lien ou prélève automatiquement chaque mois.</p>
                      <ul>
                        <li><Check size={13} /> Lien de paiement carte bancaire</li>
                        <li><Check size={13} /> Prélèvement SEPA pour un abonnement mensuel</li>
                        <li><Check size={13} /> Frais de service et inscription professionnelle requis</li>
                      </ul>
                      <span className="billing-option-note">Utile quand vous avez plusieurs clients mensuels à relancer.</span>
                    </article>
                  </div>
                  <div className="billing-warning"><Lightbulb size={15} /><span>L’encaissement se fait toujours au nom de votre activité, jamais sur votre compte personnel pour le compte d’un client. Vérifiez votre statut et vos obligations auprès d’un professionnel avant de choisir votre solution de paiement.</span></div>
                </section>

                <section className="panel">
                  <div className="panel-heading"><div><div className="panel-title-line"><h2>Votre échéancier type</h2></div><p>Basé sur la création à {formatEuro(OFFER_SETUP.price)} et l’accompagnement mensuel.</p></div><span className="score-pilot-tag"><Clock3 size={14} /> 50 / 50</span></div>
                  <div className="billing-schedule">
                    <div><span className="billing-step">Étape 1 — à la signature</span><strong>{formatEuro(computePaymentSchedule(OFFER_SETUP.price).deposit)}</strong><em>Acompte de {computePaymentSchedule(OFFER_SETUP.price).depositPercent}%</em></div>
                    <div><span className="billing-step">Étape 2 — à la mise en ligne</span><strong>{formatEuro(computePaymentSchedule(OFFER_SETUP.price).balance)}</strong><em>Solde restant</em></div>
                    <div><span className="billing-step">Chaque mois ensuite</span><strong>{formatEuro(OFFER_MONTHLY.price)}</strong><em>Accompagnement visibilité</em></div>
                  </div>
                  <div className="billing-timeline">
                    <div><i /><span>Devis signé</span><strong>acompte facturé</strong></div>
                    <div><i /><span>Production du site</span><strong>vous travaillez déjà rémunéré</strong></div>
                    <div><i /><span>Mise en ligne</span><strong>solde facturé</strong></div>
                    <div><i /><span>Mois suivants</span><strong>facture mensuelle</strong></div>
                  </div>
                </section>
              </div>

              <section className="panel billing-builder">
                <div className="panel-heading"><div><div className="panel-title-line"><h2>Générer une facture</h2></div><p>Sélectionnez l’étape, complétez vos informations et copiez le document.</p></div></div>
                <div className="billing-builder-grid">
                  <div className="billing-fields">
                    <div className="billing-kind-tabs">{[["deposit", "Acompte"], ["balance", "Solde"], ["monthly", "Mensuel"]].map(([value, label]) => <button className={invoiceKind === value ? "billing-kind billing-kind-active" : "billing-kind"} key={value} onClick={() => setInvoiceKind(value as InvoiceKind)} type="button">{label}<strong>{formatEuro(invoiceTotal(suggestInvoiceLines(value as InvoiceKind, OFFER_SETUP.price)))}</strong></button>)}</div>
                    <label>Client facturé<input maxLength={160} onChange={(event) => setInvoiceForm({ ...invoiceForm, clientName: event.target.value })} placeholder="Ex. Boulangerie Martin" value={invoiceForm.clientName} /></label>
                    <div className="billing-two-fields">
                      <label>Numéro de facture<input maxLength={40} onChange={(event) => setInvoiceForm({ ...invoiceForm, invoiceNumber: event.target.value })} value={invoiceForm.invoiceNumber} /></label>
                      <button className="secondary-button" onClick={nextInvoiceNumber} type="button"><WandSparkles size={14} /> Numéro suivant</button>
                    </div>
                    <div className="billing-two-fields">
                      <label>Date d’émission<input maxLength={20} onChange={(event) => setInvoiceForm({ ...invoiceForm, issueDate: event.target.value })} value={invoiceForm.issueDate} /></label>
                      <label>Date d’échéance<input maxLength={20} onChange={(event) => setInvoiceForm({ ...invoiceForm, dueDate: event.target.value })} placeholder="Ex. 30 jours" value={invoiceForm.dueDate} /></label>
                    </div>
                    <label>Mode de paiement<select onChange={(event) => setInvoiceMethod(event.target.value as InvoiceMethod)} value={invoiceMethod}>{INVOICE_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
                  </div>
                  <div className="billing-fields">
                    <label>Votre nom / raison sociale<input maxLength={160} onChange={(event) => setInvoiceForm({ ...invoiceForm, sellerName: event.target.value })} placeholder="Ex. Studio clair" value={invoiceForm.sellerName} /></label>
                    <div className="billing-two-fields">
                      <label>Votre SIRET<input maxLength={20} onChange={(event) => setInvoiceForm({ ...invoiceForm, sellerSiret: event.target.value })} placeholder="14 chiffres" value={invoiceForm.sellerSiret} /></label>
                      <label>Votre e-mail<input maxLength={160} onChange={(event) => setInvoiceForm({ ...invoiceForm, sellerEmail: event.target.value })} placeholder="contact@…" value={invoiceForm.sellerEmail} /></label>
                    </div>
                    <label>Votre adresse<textarea maxLength={300} onChange={(event) => setInvoiceForm({ ...invoiceForm, sellerAddress: event.target.value })} placeholder="Adresse complète de votre activité" rows={2} value={invoiceForm.sellerAddress} /></label>
                    <label className="billing-checkbox"><input checked={invoiceForm.vatExempt} onChange={(event) => setInvoiceForm({ ...invoiceForm, vatExempt: event.target.checked })} type="checkbox" /> J’applique la mention « TVA non applicable, art. 293 B du CGI » (franchise en base)</label>
                    <div className="billing-recap"><span>Montant facturé</span><strong>{formatEuro(invoiceTotal(invoiceLines))}</strong></div>
                  </div>
                </div>
                <div className="billing-actions">
                  <button className="primary-button compact-primary" onClick={buildInvoice} type="button"><ReceiptText size={15} /> Générer la facture</button>
                  {generatedInvoice && <button className="secondary-button" onClick={copyInvoice} type="button"><ClipboardCheck size={15} /> Copier</button>}
                  {generatedInvoice && <button className="secondary-button" disabled={isSavingInvoice} onClick={saveInvoice} type="button">{isSavingInvoice ? "Enregistrement…" : "Suivre ce paiement"}</button>}
                </div>
                {generatedInvoice && <pre className="billing-output">{generatedInvoice}</pre>}
                <div className="billing-disclaimer"><Lightbulb size={15} /><span>Ce modèle vous aide à préparer un document, il ne remplace pas un conseil comptable ou juridique. Vérifiez les mentions obligatoires applicables à votre situation et votre régime de TVA.</span></div>
              </section>

              <section className="panel full-panel">
                <div className="panel-heading"><div><div className="panel-title-line"><h2>Suivi des paiements</h2><span className="soft-count">{invoices.length}</span></div><p>Relancez rapidement : un encaissement oublié coûte plus cher qu’une relance.</p></div></div>
                {invoices.length === 0 ? (
                  <div className="empty-state"><span className="empty-icon"><ReceiptText size={20} /></span><strong>Aucune facture suivie</strong><p>Générez une facture ci-dessus puis enregistrez-la pour suivre son règlement.</p></div>
                ) : (
                  <div className="project-table-wrap"><table className="project-table"><thead><tr><th>FACTURE</th><th>CLIENT</th><th>TYPE</th><th>MONTANT</th><th>MODE</th><th>STATUT</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id}><td><div className="table-client"><strong>{invoice.invoiceNumber || "Sans numéro"}</strong><span>{invoice.issueDate || "date à préciser"}</span></div></td><td><span className="objective-cell">{invoice.clientName}</span></td><td>{invoice.kind}</td><td><strong className="billing-amount">{formatEuro(invoice.amount)}</strong></td><td>{invoice.method}</td><td><span className={`status-pill ${invoice.status === "Payée" ? "status-live" : invoice.status === "En retard" ? "status-attention" : "status-progress"}`}><i />{invoice.status}</span></td></tr>)}</tbody></table></div>
                )}
              </section>
            </div>
          )}

          {activeView === "projects" && (
            <section className="panel full-panel projects-page-panel">
              <div className="panel-heading projects-page-heading"><div><div className="panel-title-line"><h2>Portfolio des sites</h2><span className="soft-count">{projects.length}</span></div><p>Les informations saisies au brief sont enregistrées dans votre espace.</p></div><button className="primary-button compact-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={16} /> Ajouter un projet</button></div>
              <div className="project-toolbar"><div className="filter-tabs">{["Tous", "En ligne", "En cours", "À optimiser"].map((filter) => <button className={projectFilter === filter ? "filter-tab filter-tab-active" : "filter-tab"} key={filter} onClick={() => setProjectFilter(filter)} type="button">{filter}{filter === "Tous" && <span>{projects.length}</span>}</button>)}</div><span className="toolbar-result">{filteredProjects.length} projet{filteredProjects.length > 1 ? "s" : ""}</span></div>
              <ProjectTable projects={filteredProjects} onSelect={(project) => notify(project.name, `${project.objective}. Préparez un brief ou ajoutez le site réel pour lancer le suivi.`)} />
              {filteredProjects.length === 0 && <div className="empty-state"><span className="empty-icon"><BriefcaseBusiness size={20} /></span><strong>Aucun projet pour le moment</strong><p>Ajoutez une entreprise pour générer un brief de site et un premier plan SEO.</p><button className="primary-button compact-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={16} /> Créer un projet</button></div>}
              <div className="table-disclaimer"><Lightbulb size={15} /><span>Les exemples présentés servent à illustrer l’espace. Les scores SEO sont indicatifs tant qu’un audit réel n’a pas été effectué.</span></div>
            </section>
          )}

          {activeView === "seo" && (
            <div className="seo-page-grid">
              <section className="panel seo-score-panel"><div className="panel-heading"><div><span className="mini-kicker"><span className="mini-kicker-line" /> LA MÉTHODE EN 4 PILIERS</span><h2>Les fondamentaux d’un site visible</h2><p>Utilisez cette base pour cadrer vos offres et vos audits clients.</p></div><span className="score-pilot-tag"><Target size={14} /> Guide de démarrage</span></div><div className="seo-pillars-grid"><article className="seo-pillar"><span className="pillar-number">01</span><div className="pillar-icon pillar-icon-green"><Search size={18} /></div><h3>Comprendre la recherche</h3><p>Identifiez le service, la zone et le besoin réellement tapés par vos clients.</p><span className="pillar-example"><CheckCircle2 size={14} /> Exemple : plombier à Nantes</span></article><article className="seo-pillar"><span className="pillar-number">02</span><div className="pillar-icon pillar-icon-blue"><FileText size={18} /></div><h3>Créer les bonnes pages</h3><p>Une page utile par service clé. Des titres clairs, des réponses concrètes, des preuves vérifiables.</p><span className="pillar-example"><CheckCircle2 size={14} /> Une page = une intention</span></article><article className="seo-pillar"><span className="pillar-number">03</span><div className="pillar-icon pillar-icon-amber"><Globe2 size={18} /></div><h3>Optimiser le site</h3><p>Travaillez la vitesse, la version mobile, les liens et les données structurées essentielles.</p><span className="pillar-example"><CheckCircle2 size={14} /> Mobile, rapide, indexable</span></article><article className="seo-pillar"><span className="pillar-number">04</span><div className="pillar-icon pillar-icon-lilac"><TrendingUp size={18} /></div><h3>Mesurer et progresser</h3><p>Suivez les clics, les demandes de contact et les requêtes dans Search Console.</p><span className="pillar-example"><CheckCircle2 size={14} /> Des mesures, pas des promesses</span></article></div></section>
              <div className="seo-bottom-grid"><section className="panel seo-checklist"><div className="panel-heading"><div><h2>Votre routine mensuelle</h2><p>Une base simple à proposer dans un forfait de suivi.</p></div><span className="routine-icon"><Clock3 size={17} /></span></div><div className="checklist-items"><div className="checklist-item"><span className="checklist-check"><Check size={13} /></span><div><strong>Vérifier les performances</strong><span>Pages lentes, erreurs mobile ou liens cassés.</span></div><span className="check-frequency">Chaque mois</span></div><div className="checklist-item"><span className="checklist-check"><Check size={13} /></span><div><strong>Suivre les recherches locales</strong><span>Impressions, clics et requêtes dans Search Console.</span></div><span className="check-frequency">Chaque mois</span></div><div className="checklist-item"><span className="checklist-empty" /><div><strong>Publier un contenu réellement utile</strong><span>Répondez aux questions fréquentes des clients.</span></div><span className="check-frequency">1 contenu</span></div><div className="checklist-item"><span className="checklist-empty" /><div><strong>Faire le point avec le client</strong><span>Reliez les actions aux appels ou formulaires reçus.</span></div><span className="check-frequency">30 minutes</span></div></div><div className="checklist-note"><Lightbulb size={15} /> N’annoncez jamais une position Google garantie : le référencement dépend de nombreux facteurs.</div></section><section className="panel offer-card"><span className="offer-label"><Sparkles size={14} /> UNE OFFRE À TESTER</span><h2>Simple à expliquer.<br /><em>Facile à faire évoluer.</em></h2><p>Commencez par un site vitrine, puis proposez un accompagnement mensuel transparent.</p><div className="offer-lines"><div><span>01</span><strong>Site vitrine clair</strong></div><div><span>02</span><strong>SEO local de base</strong></div><div><span>03</span><strong>Suivi & améliorations</strong></div></div><button className="offer-button" onClick={() => setCreateOpen(true)} type="button">Préparer un premier brief <ArrowRight size={15} /></button></section></div>
            </div>
          )}

          {activeView === "briefs" && (
            <div className="briefs-grid"><section className="panel brief-builder-panel"><div className="brief-builder-heading"><span className="brief-builder-icon"><WandSparkles size={19} /></span><div><span className="mini-kicker"><span className="mini-kicker-line" /> BRIEF STRUCTURÉ</span><h2>Votre point de départ, prêt à copier.</h2><p>Ajoutez un client et obtenez un prompt contextualisé pour travailler avec l’IA de votre choix.</p></div></div>{generatedBrief ? <><div className="generated-meta"><div className="generated-live"><CheckCircle2 size={15} /> Brief préparé à partir du projet enregistré</div><button className="subtle-link" onClick={copyBrief} type="button"><ClipboardCheck size={15} /> Copier le brief</button></div><pre className="prompt-output">{generatedBrief}</pre><div className="brief-actions-row"><button className="primary-button compact-primary" onClick={copyBrief} type="button"><ClipboardCheck size={16} /> Copier le prompt</button><button className="secondary-button" onClick={() => setCreateOpen(true)} type="button"><Plus size={15} /> Un autre projet</button></div></> : <div className="brief-empty"><div className="brief-empty-art"><div className="empty-art-sheet"><span /><span /><span /><b><Sparkles size={16} /></b></div></div><h3>Chaque client mérite un brief à lui.</h3><p>Un bon prompt ne remplace pas votre stratégie : il l’aide à aller plus vite. Renseignez le secteur, l’objectif et le contexte de l’entreprise.</p><button className="primary-button compact-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={16} /> Créer le premier brief</button></div>}</section><aside className="brief-sidebar"><section className="panel prompt-guide"><span className="prompt-guide-icon"><BookOpen size={18} /></span><h3>Ce que le brief prépare</h3><ul><li><Check size={14} /> Arborescence et parcours</li><li><Check size={14} /> Direction artistique</li><li><Check size={14} /> Contenu de la page d’accueil</li><li><Check size={14} /> Mots-clés et plan SEO</li></ul></section><section className="human-note"><span className="human-note-icon"><Lightbulb size={17} /></span><div><strong>Gardez la main.</strong><p>Vérifiez chaque fait, validez le ton avec votre client et ne publiez jamais des textes IA sans relecture.</p></div></section><div className="brief-security"><span><CheckCircle2 size={15} /> Données enregistrées dans votre espace</span><span><Globe2 size={15} /> Compatible avec votre IA habituelle</span></div></aside></div>
          )}

          {activeView === "clients" && (
            <section className="clients-view"><div className="client-summary-row"><div className="panel client-summary-card"><div className="stat-icon stat-icon-green"><UsersRound size={18} /></div><strong>{projects.length.toString().padStart(2, "0")}</strong><span>fiches entreprise</span></div><div className="panel client-summary-card"><div className="stat-icon stat-icon-blue"><Globe2 size={18} /></div><strong>{onlineCount.toString().padStart(2, "0")}</strong><span>sites en ligne</span></div><div className="client-next-step"><span className="tip-icon"><Lightbulb size={17} /></span><div><strong>Conseil : créez des cas clients</strong><p>Avec l’accord de vos clients, documentez les résultats mesurés et les étapes réalisées. Cela renforcera votre propre crédibilité.</p></div></div></div><section className="panel full-panel"><div className="panel-heading"><div><div className="panel-title-line"><h2>Vos entreprises partenaires</h2><span className="soft-count">{filteredProjects.length}</span></div><p>Retrouvez les informations essentielles de chaque client.</p></div><button className="primary-button compact-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={16} /> Ajouter un client</button></div><div className="client-card-grid">{filteredProjects.map((project, index) => <article className="client-card" key={project.id}><div className={`client-logo client-color-${index % 4}`}>{getInitials(project.name)}</div><div className="client-card-body"><div className="client-name-line"><h3>{project.name}</h3><span className={`status-pill ${project.status === "En ligne" ? "status-live" : project.status === "En cours" ? "status-progress" : "status-attention"}`}><i /> {project.status}</span></div><span className="client-industry">{project.industry}</span><div className="client-url"><Globe2 size={14} /> {project.website || "Site à définir"}</div><div className="client-card-footer"><span>Objectif</span><strong>{project.objective}</strong></div></div><button aria-label={`Voir ${project.name}`} className="icon-button client-open-button" onClick={() => notify(project.name, `${project.objective}. Ajoutez le site réel pour démarrer le suivi.`)} type="button"><ArrowUpRight size={17} /></button></article>)}</div>{filteredProjects.length === 0 && <div className="empty-state"><span className="empty-icon"><UsersRound size={20} /></span><strong>Aucun client à afficher</strong><p>Créez une fiche pour préparer son site et ses priorités.</p></div>}</section></section>
          )}

          <footer className="page-footer"><span>Fait avec soin pour les indépendants du web <span className="footer-heart">♥</span></span><span>studio clair <i /> Votre partenaire de croissance</span></footer>
        </div>
      </section>

      {createOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}><section aria-labelledby="new-project-title" aria-modal="true" className="project-modal" role="dialog"><div className="modal-top"><div className="modal-icon"><Sparkles size={20} /></div><button aria-label="Fermer" className="icon-button modal-close" onClick={() => setCreateOpen(false)} type="button"><X size={18} /></button></div><span className="mini-kicker"><span className="mini-kicker-line" /> NOUVEAU CLIENT</span><h2 id="new-project-title">On pose les bases du projet.</h2><p className="modal-intro">Ces quelques infos créent votre fiche client et un premier brief de travail.</p><form className="project-form" onSubmit={handleCreateProject}><label>Nom de l’entreprise <input autoFocus maxLength={160} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ex. Boulangerie Martin" required value={form.name} /></label><div className="form-two-columns"><label>Secteur d’activité <input maxLength={120} onChange={(event) => setForm({ ...form, industry: event.target.value })} placeholder="Ex. Artisan boulanger" required value={form.industry} /></label><label>Site web actuel <input maxLength={255} onChange={(event) => setForm({ ...form, website: event.target.value })} placeholder="https://exemple.fr" value={form.website} /></label></div><label>Objectif principal <textarea maxLength={500} onChange={(event) => setForm({ ...form, objective: event.target.value })} placeholder="Ex. Générer des demandes de devis auprès des clients de la région." required rows={3} value={form.objective} /></label><div className="form-helper"><Lightbulb size={14} /> Soyez précis : le brief IA sera plus pertinent.</div><button className="primary-button modal-submit" disabled={isSaving} type="submit">{isSaving ? <LoaderCircle className="spin" size={17} /> : <WandSparkles size={17} />}{isSaving ? "Enregistrement…" : "Enregistrer & préparer le brief"}<ArrowRight size={16} /></button><div className="modal-privacy"><CheckCircle2 size={14} /> Le projet sera enregistré dans votre espace.</div></form></section></div>}

      {toast && <div className="toast-message" role="status"><div className="toast-check"><Check size={15} /></div><div><strong>{toast.title}</strong><span>{toast.description}</span></div><button aria-label="Fermer le message" onClick={() => setToast(null)} type="button"><X size={15} /></button></div>}
    </main>
  );
}

function ProjectTable({ projects, onSelect }: { projects: Project[]; onSelect: (project: Project) => void }) {
  return (
    <div className="project-table-wrap"><table className="project-table"><thead><tr><th>ENTREPRISE</th><th>OBJECTIF</th><th>ÉTAT DU SITE</th><th>SCORE INDICATIF</th><th><span className="sr-only">Ouvrir le projet</span></th></tr></thead><tbody>{projects.map((project, index) => <tr key={project.id} onClick={() => onSelect(project)}><td><div className="table-client"><div className={`client-logo client-color-${index % 4}`}>{getInitials(project.name)}</div><div><strong>{project.name}</strong><span>{project.industry}</span></div></div></td><td><span className="objective-cell">{project.objective}</span></td><td><span className={`status-pill ${project.status === "En ligne" ? "status-live" : project.status === "En cours" ? "status-progress" : "status-attention"}`}><i />{project.status}</span></td><td><div className="score-cell"><span className="score-track"><i className={getScoreColor(project.seoScore)} style={{ width: `${Math.max(project.seoScore, 4)}%` }} /></span><strong>{project.seoScore}</strong></div></td><td><button aria-label={`Ouvrir ${project.name}`} className="table-more" onClick={(event) => { event.stopPropagation(); onSelect(project); }} type="button"><MoreHorizontal size={18} /></button></td></tr>)}</tbody></table></div>
  );
}
