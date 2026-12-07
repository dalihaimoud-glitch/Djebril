"use client";

import { ArrowRight, Eye, EyeOff, ExternalLink, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";

type Props = {
  redirectTo: string;
  defaultPassword: string | null;
  defaultResetCode: string | null;
};

export function LoginForm({ redirectTo, defaultPassword, defaultResetCode }: Props) {
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visibleField, setVisibleField] = useState<"password" | "newPassword" | "confirmPassword" | null>("password");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [cookieBlocked, setCookieBlocked] = useState(false);

  const toggleVisibility = (field: "password" | "newPassword" | "confirmPassword") => {
    setVisibleField((current) => (current === field ? null : field));
  };

  const enterStudio = (target: string) => {
    // Navigation complète : le navigateur renvoie le cookie de session,
    // ce qui est plus fiable qu’une navigation côté routeur.
    window.location.replace(target);
  };

  const verifySessionThenEnter = (target: string) => {
    window.setTimeout(async () => {
      try {
        const check = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" });
        if (check.ok) {
          enterStudio(target);
          return;
        }
        // Le cookie de session n’a pas été conservé (aperçu dans un cadre,
        // cookies tiers bloqués). On l’explique clairement à l’utilisateur.
        setCookieBlocked(true);
        setError(null);
        setIsBusy(false);
      } catch {
        enterStudio(target);
      }
    }, 120);
  };

  const openInNewTab = () => {
    window.open(`${window.location.origin}/connexion`, "_blank", "noopener,noreferrer");
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    setCookieBlocked(false);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "same-origin",
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !data.ok) {
        setError(data.error || "Connexion impossible.");
        setIsBusy(false);
        return;
      }

      verifySessionThenEnter(redirectTo);
    } catch {
      setError("Connexion impossible. Vérifiez votre connexion internet.");
      setIsBusy(false);
    }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setCookieBlocked(false);

    if (newPassword !== confirmPassword) {
      setError("Les deux mots de passe ne sont pas identiques.");
      return;
    }

    setIsBusy(true);

    try {
      const response = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: resetCode, newPassword }),
        credentials: "same-origin",
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !data.ok) {
        setError(data.error || "Réinitialisation impossible.");
        setIsBusy(false);
        return;
      }

      verifySessionThenEnter(redirectTo);
    } catch {
      setError("Réinitialisation impossible. Vérifiez votre connexion internet.");
      setIsBusy(false);
    }
  };

  const switchMode = (next: "login" | "reset") => {
    setMode(next);
    setError(null);
    setCookieBlocked(false);
  };

  return (
    <main className="login-screen">
      <div className="login-glow login-glow-one" />
      <div className="login-glow login-glow-two" />
      <div className="login-grid" aria-hidden="true" />

      <section className="login-card">
        <div className="login-brand">
          <div className="brand-mark login-brand-mark"><span /></div>
          <span className="login-brand-name">studio<span>clair</span></span>
        </div>

        <span className="login-kicker"><LockKeyhole size={13} /> ESPACE PRIVÉ</span>
        <h1>{mode === "login" ? "Votre studio, rien que pour vous." : "Définissez un nouveau mot de passe."}</h1>
        <p>
          {mode === "login"
            ? "Entrez votre mot de passe pour accéder à vos projets clients, vos briefs IA et votre suivi SEO."
            : "Utilisez votre code de secours, puis choisissez un mot de passe d’au moins 8 caractères."}
        </p>

        {cookieBlocked && (
          <div className="login-blocked" role="alert">
            <span className="login-blocked-icon"><TriangleAlert size={16} /></span>
            <div>
              <strong>Vous êtes identifié, mais la session n’a pas pu être mémorisée.</strong>
              <p>
                Votre navigateur a refusé le cookie de connexion, généralement parce que cette page est affichée dans
                un cadre d’aperçu. Ouvrez le tableau de bord dans un onglet séparé, puis reconnectez-vous : cela
                fonctionnera normalement.
              </p>
              <button onClick={openInNewTab} type="button">
                <ExternalLink size={14} /> Ouvrir dans un nouvel onglet
              </button>
            </div>
          </div>
        )}

        {mode === "login" ? (
          <form className="login-form" onSubmit={handleLogin}>
            <label>
              Mot de passe
              <span className="password-field">
                <input
                  autoComplete="current-password"
                  autoFocus
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Votre mot de passe"
                  required
                  type={visibleField === "password" ? "text" : "password"}
                  value={password}
                />
                <button
                  aria-label={visibleField === "password" ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  onClick={() => toggleVisibility("password")}
                  type="button"
                >
                  {visibleField === "password" ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            {error && <div className="login-error" role="alert">{error}</div>}

            <button className="login-submit" disabled={isBusy || password.trim().length === 0} type="submit">
              {isBusy ? <LoaderCircle className="spin" size={17} /> : <ShieldCheck size={17} />}
              {isBusy ? "Vérification…" : "Se connecter"}
              {!isBusy && <ArrowRight size={16} />}
            </button>

            <button className="login-switch" disabled={isBusy} onClick={() => switchMode("reset")} type="button">
              Mot de passe oublié ?
            </button>
          </form>
        ) : (
          <form className="login-form" onSubmit={handleReset}>
            <label>
              Code de secours
              <span className="password-field">
                <input
                  autoComplete="off"
                  autoFocus
                  name="code"
                  onChange={(event) => setResetCode(event.target.value)}
                  placeholder="Votre code de secours"
                  required
                  type="text"
                  value={resetCode}
                />
                <KeyRound size={16} />
              </span>
            </label>

            <label>
              Nouveau mot de passe
              <span className="password-field">
                <input
                  autoComplete="new-password"
                  name="newPassword"
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="8 caractères minimum"
                  required
                  type={visibleField === "newPassword" ? "text" : "password"}
                  value={newPassword}
                />
                <button
                  aria-label={visibleField === "newPassword" ? "Masquer" : "Afficher"}
                  onClick={() => toggleVisibility("newPassword")}
                  type="button"
                >
                  {visibleField === "newPassword" ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            <label>
              Confirmer le mot de passe
              <span className="password-field">
                <input
                  autoComplete="new-password"
                  name="confirmPassword"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Répétez le mot de passe"
                  required
                  type={visibleField === "confirmPassword" ? "text" : "password"}
                  value={confirmPassword}
                />
                <button
                  aria-label={visibleField === "confirmPassword" ? "Masquer" : "Afficher"}
                  onClick={() => toggleVisibility("confirmPassword")}
                  type="button"
                >
                  {visibleField === "confirmPassword" ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            {error && <div className="login-error" role="alert">{error}</div>}

            <button
              className="login-submit"
              disabled={isBusy || resetCode.trim().length === 0 || newPassword.trim().length < 8}
              type="submit"
            >
              {isBusy ? <LoaderCircle className="spin" size={17} /> : <KeyRound size={17} />}
              {isBusy ? "Enregistrement…" : "Enregistrer et se connecter"}
            </button>

            <button className="login-switch" disabled={isBusy} onClick={() => switchMode("login")} type="button">
              Retour à la connexion
            </button>
          </form>
        )}

        {defaultPassword && mode === "login" && !cookieBlocked && (
          <div className="login-hint">
            <strong>Première connexion</strong>
            <p>
              Mot de passe de départ : <code>{defaultPassword}</code>. Recopiez-le exactement, sans espace avant ni
              après. Vous pourrez ensuite le changer après vous être connecté.
            </p>
          </div>
        )}

        {defaultResetCode && mode === "reset" && !cookieBlocked && (
          <div className="login-hint">
            <strong>Code de secours de départ</strong>
            <p>
              Code : <code>{defaultResetCode}</code>. Il sert uniquement à définir votre premier mot de passe
              personnel. Après la réinitialisation, cet encadré disparaît.
            </p>
          </div>
        )}

        <div className="login-footer">
          <span>Session sécurisée par cookie signé, valable 12 heures.</span>
          <span>Si la page ne change pas après la connexion, ouvrez le tableau de bord dans un nouvel onglet.</span>
        </div>
      </section>
    </main>
  );
}
