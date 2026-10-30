import type { Metadata, Viewport } from "next";
import "./globals.css";
import { I18nProvider } from "@/components/i18n-client";
import { ServiceWorker } from "@/components/sw";
import { dictFor } from "@/i18n";
import { getI18n } from "@/server/i18n";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "Mercury Alliance · DLX electric scooter", template: "%s · Mercury Alliance" },
  description:
    "Mercury Alliance makes the DLX electric scooter in India: 80–90 km per charge, lithium battery with smart BMS, delivered through outlets near you. Book for ₹15,000.",
  applicationName: "Mercury Alliance",
  icons: { icon: [{ url: "/brand/logo.svg", type: "image/svg+xml" }, { url: "/brand/favicon-48.png", sizes: "48x48" }], apple: "/brand/icon-180.png" },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "Mercury Alliance · DLX electric scooter",
    description: "Made in India. 80–90 km per charge. Book for ₹15,000.",
    images: ["/images/lineup.png"],
    type: "website",
    locale: "en_IN",
  },
};

export const viewport: Viewport = {
  themeColor: "#e1251b",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getI18n();
  return (
    <html lang={locale} data-scroll-behavior="smooth">
      <body className="min-h-dvh">
        <I18nProvider locale={locale} dict={dictFor(locale)}>
          {children}
        </I18nProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
