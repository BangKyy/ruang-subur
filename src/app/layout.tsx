import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Ruang Subur — Perpustakaan & Ruang Baca", template: "%s — Ruang Subur" },
  description: "Biar ide tumbuh subur. Perpustakaan dan ruang baca Sumur Creative untuk orang kreatif.",
  openGraph: { siteName: "Ruang Subur", locale: "id_ID", type: "website" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${geist.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <a href="#isi" className="sr-only focus:not-sr-only focus:absolute focus:bg-white focus:p-2">Lompat ke isi</a>
        <Nav />
        <main id="isi" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
        <footer className="mt-12 border-t border-ink/10 py-8 text-center text-sm text-ink/70">
          <p>Ruang Subur · Selasa–Sabtu 10.00–20.00 · 12 kursi</p>
          <p className="mt-1">read subur, think lebur.</p>
        </footer>
      </body>
    </html>
  );
}
