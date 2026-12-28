import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { productConfig } from "@/lib/config";
import { SiteShell } from "@/components/layout/site-shell";

// Both fonts are bundled from npm rather than fetched from Google at build
// time: if that download fails, Next.js silently falls back to a system
// font, and most of those lack Uthmani marks (alif wasla, small high
// letters), which drops letters from the ayah. The arabic subset covers
// every character in the synchronized Quran text.
const quranFont = localFont({
  src: "../node_modules/@fontsource/amiri-quran/files/amiri-quran-arabic-400-normal.woff2",
  weight: "400",
  display: "swap",
  variable: "--font-quran",
  adjustFontFallback: false
});

const uiFont = localFont({
  src: "../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-ui"
});

export const metadata: Metadata = {
  title: {
    default: productConfig.fullTitle,
    template: `%s · ${productConfig.name}`
  },
  applicationName: productConfig.name,
  description: productConfig.description,
  openGraph: {
    title: productConfig.fullTitle,
    description: productConfig.tagline,
    siteName: productConfig.name,
    locale: "id_ID",
    type: "website"
  },
  other: {
    google: "notranslate"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" translate="no" data-scroll-behavior="smooth">
      <body className={`${quranFont.variable} ${uiFont.variable}`}>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
