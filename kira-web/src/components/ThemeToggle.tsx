"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "dark" | "light";

const THEME_COLOR: Record<Theme, string> = {
  dark: "#0A0F0A",
  light: "#D7CAB7",
};

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  // Next membuat satu tag per media query; samakan semuanya dengan pilihan manual.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute("media");
    m.setAttribute("content", THEME_COLOR[theme]);
  });
}

/**
 * Pengalih mode gelap/terang. Mode terang untuk dipakai di kebun (kontras
 * tinggi di bawah matahari), mode gelap untuk demo/presentasi.
 * Nilai awal sudah dipasang oleh skrip di <head> (lihat layout.tsx).
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "light" ? "light" : "dark");
  }, []);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
    try {
      localStorage.setItem("kira-theme", next);
    } catch {
      /* penyimpanan diblokir: pilihan hanya berlaku di sesi ini */
    }
  }

  const isLight = theme === "light";
  const label = isLight ? "Ganti ke mode gelap" : "Ganti ke mode terang";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      // Sebelum hydrate, tombol tetap tampil tapi tanpa ikon salah.
      className="flex size-9 items-center justify-center rounded-full border border-mist/10 bg-mist/[0.04] text-mist/70 transition-colors hover:bg-mist/10 hover:text-mist"
    >
      {theme === null ? null : isLight ? (
        <Moon className="size-4" aria-hidden="true" />
      ) : (
        <Sun className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}
