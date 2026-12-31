import type { Metadata } from "next";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import { SiteHeader } from "@/components/SiteHeader";
import { learnerLabel, optionalLearner } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "Modularium Academy",
  description: "Kurse zu B2B-Software, KI-Automatisierung, Produktdaten und White-Label-Konfiguratoren.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const identity = await optionalLearner(await headers());
  const viewer = identity.verified
    ? `Angemeldet als ${learnerLabel(identity)}${identity.simulated ? " (lokale Vorschau)" : ""}`
    : "Nicht angemeldet";
  return (
    <html lang="de">
      <body>
        <a className="skip" href="#main">
          Zum Inhalt
        </a>
        <SiteHeader viewer={viewer} />
        <main id="main" className="wrap">
          {children}
        </main>
        <footer className="site">
          <div className="wrap">
            <p>Modularium Academy · Beispielinhalte sind gekennzeichnet · Anbieter: Modularium, Arnsberg</p>
            <p>
              <a href="https://www.modularium.io/impressum/">Impressum</a>
              {" · "}
              <a href="https://www.modularium.io/datenschutz/">Datenschutz</a>
            </p>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
