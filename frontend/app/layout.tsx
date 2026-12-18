import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Cormorant_Garamond } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-serif-brand",
  display: "swap",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: {
    default: "Zë | Creatives Studio — Connecting Creatives, Clients & Ideas.",
    template: "%s | Zë | Creatives Studio",
  },
  description:
    "Zë | Creatives Studio is a curated creative talent marketplace connecting ambitious clients with talented creative professionals across design, photography, film, music, fashion, tech, and more.",
  keywords: ["creative jobs", "creative talent", "design jobs", "creative marketplace", "hire creatives", "creative professionals"],
  authors: [{ name: "Zë | Creatives Studio" }],
  creator: "Zë | Creatives Studio",
  metadataBase: new URL("https://ze-creatives.vercel.app"),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://ze-creatives.vercel.app",
    siteName: "Zë | Creatives Studio",
    title: "Zë | Creatives Studio — Connecting Creatives, Clients & Ideas.",
    description: "Discover inspiring creative opportunities and connect with ambitious brands.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Zë | Creatives Studio",
    description: "Connecting Creatives, Clients & Ideas.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${cormorant.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://ze-creatives.onrender.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://ze-creatives.onrender.com" />
      </head>
      <body className="min-h-screen bg-brand-bg antialiased" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
