import type { Metadata } from "next";
import { DEFAULT_PASSWORD } from "@/lib/auth";
import { getFallbackResetCode, hasCustomPassword } from "@/lib/credentials";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connexion — studio clair",
  robots: { index: false, follow: false },
};

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string }>;
}) {
  const params = await searchParams;
  const target = typeof params.suite === "string" && params.suite.startsWith("/") ? params.suite : "/";
  const customPassword = await hasCustomPassword();

  // En production, aucune valeur de connexion n’est affichée : le code source
  // est public, donc ces valeurs ne doivent jamais apparaître à l’écran.
  const showDefaults = !customPassword && process.env.NODE_ENV !== "production";

  return (
    <LoginForm
      redirectTo={target}
      defaultPassword={showDefaults ? DEFAULT_PASSWORD : null}
      defaultResetCode={showDefaults ? getFallbackResetCode() : null}
    />
  );
}
