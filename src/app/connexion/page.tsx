import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEFAULT_PASSWORD, SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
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
  const cookieStore = await cookies();
  if (await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value)) {
    redirect("/");
  }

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
