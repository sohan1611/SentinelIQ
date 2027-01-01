import type { Metadata } from "next";
import { Inter, Playfair_Display, IBM_Plex_Mono } from "next/font/google";
import { AuthProvider } from "@/contexts/AuthContext";
import "./globals.css";

const inter = Inter({ 
  subsets: ["latin"], 
  weight: ["400", "500", "600"],
  variable: "--font-sans", 
  display: 'swap' 
});

const playfair = Playfair_Display({ 
  subsets: ["latin"], 
  weight: ["400"],
  variable: "--font-serif", 
  display: 'swap' 
});

const ibmPlexMono = IBM_Plex_Mono({ 
  subsets: ["latin"], 
  weight: ["400", "500", "700"], 
  variable: "--font-mono", 
  display: 'swap' 
});

const title = "SentinelIQ | Corporate Fraud Early Warning";
const description = "Screen public companies for accounting red flags: a 0–100 Corporate Integrity Score with plain-language explanations, built on financial statements, SEC filings and news.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", siteName: "SentinelIQ" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${playfair.variable} ${ibmPlexMono.variable}`}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
