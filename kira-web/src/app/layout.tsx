import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import Link from "next/link";
import { Leaf } from "lucide-react";
import "./globals.css";
import { RobotProvider } from "@/context/RobotContext";
import Navbar from "@/components/Navbar";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
});

const body = Figtree({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "KIRA - Pemantauan Tanaman",
  description:
    "Pantau kesehatan tanaman Sekolah Adiwiyata dan kendalikan robot KIRA.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0F1E31" },
    { media: "(prefers-color-scheme: light)", color: "#F3F8F5" },
  ],
};

/**
 * Dijalankan sebelum render pertama supaya tidak ada kedip tema.
 * Urutan: pilihan tersimpan -> pengaturan sistem -> gelap.
 */
const themeInit = `(function(){try{var t=localStorage.getItem("kira-theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}document.documentElement.setAttribute("data-theme",t);document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.removeAttribute("media");m.setAttribute("content",t==="light"?"#F3F8F5":"#0F1E31")})}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="id"
      data-theme="dark"
      suppressHydrationWarning
      className={`${display.variable} ${body.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-screen flex-col font-sans">
        <RobotProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-mist/5">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-mist/55 lg:flex-row lg:items-center lg:justify-between">
              <p className="flex items-center gap-2">
                <Leaf className="size-4 text-teal-400" aria-hidden="true" />
                KIRA &middot; Robot pemantau tanaman Sekolah Adiwiyata
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link
                  href="/"
                  className="transition-colors hover:text-mist/80"
                >
                  Beranda
                </Link>
                <span aria-hidden="true" className="text-mist/20">
                  /
                </span>
                <Link
                  href="/controller"
                  className="transition-colors hover:text-mist/80"
                >
                  Controller
                </Link>
                <span aria-hidden="true" className="text-mist/20">
                  /
                </span>
                <span className="font-mono text-xs text-mist/45">
                  ESP32 &middot; Go &middot; Next.js
                </span>
              </p>
            </div>
          </footer>
        </RobotProvider>
      </body>
    </html>
  );
}
