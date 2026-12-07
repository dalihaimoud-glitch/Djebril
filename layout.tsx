import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "studio clair — Sites web & SEO avec l’IA",
  description:
    "Organisez vos projets web, préparez des briefs assistés par l’IA et accompagnez la visibilité SEO de vos clients.",
  // Espace privé : aucun intérêt à apparaître dans les moteurs de recherche.
  robots: { index: false, follow: false, noarchive: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
