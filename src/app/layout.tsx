import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { SITE_CONFIG } from "@/data/site";
import "./globals.css";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const sansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#09080a",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  title: SITE_CONFIG.metaTitle,
  description: SITE_CONFIG.metaDescription,
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: ["/favicon.svg"],
  },
  openGraph: {
    title: SITE_CONFIG.metaTitle,
    description: SITE_CONFIG.metaDescription,
    type: "website",
    locale: "es_AR",
    siteName: SITE_CONFIG.brandName,
    images: [
      {
        url: "/images/og-cover.jpg",
        width: 1200,
        height: 630,
        alt: "Goddess Juli — Findom argentina, tributos en Throne y agenda de sesiones",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    creator: SITE_CONFIG.handle,
    title: SITE_CONFIG.metaTitle,
    description: SITE_CONFIG.metaDescription,
    images: ["/images/og-cover.jpg"],
  },
  other: {
    rating: "adult",
    "RTA-5042-1996-1400-1577-RTA": "true",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es-AR"
      className={`${displayFont.variable} ${sansFont.variable} dark`}
    >
      <body className="min-h-screen bg-void text-ivory antialiased selection:bg-crimson/40">
        <a
          href="#contenido-principal"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ivory focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-void"
        >
          Saltar al contenido principal
        </a>
        {children}
      </body>
    </html>
  );
}
