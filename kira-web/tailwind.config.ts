import type { Config } from "tailwindcss";

/** Warna dari CSS variable berformat "R G B" supaya modifier opacity (/10) tetap bekerja. */
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /*
         * Palet KIRA — "Pastel Earth":
         *   #D7CAB7 Pastel Earth · #71774B Olive Green · #383C23 Green Kelp
         *   #85383E Soiled Pink  · #3E0911 Dark Burgundy
         *
         * Lima warna di atas adalah warna sumber. Beberapa tint/shade turunan
         * dipakai agar kontras teks tetap aman di mode gelap maupun terang.
         * Semua warna dibaca dari CSS variable (lihat globals.css) agar satu
         * set class Tailwind otomatis berganti antara mode gelap & terang.
         * Nama token = PERAN, bukan nilai:
         *   navy = latar halaman   mist = teks   teal = permukaan/status aman
         *   aqua = aksen utama     warn/alert = peringatan/bahaya
         *   soil = aksen tanah     disease = warna per kelas penyakit
         *
         * Token tambahan memakai nama warna aslinya supaya mudah dipakai
         * untuk aksen dekoratif: earth, olive, kelp, rose, burgundy.
         */
        earth: {
          DEFAULT: v("earth"),
          light: v("earth-light"),
          dark: v("earth-dark"),
        },
        olive: {
          DEFAULT: v("olive"),
          light: v("olive-light"),
          dark: v("olive-dark"),
        },
        kelp: {
          DEFAULT: v("kelp"),
          light: v("kelp-light"),
          dark: v("kelp-dark"),
        },
        rose: {
          DEFAULT: v("rose"),
          light: v("rose-light"),
          dark: v("rose-dark"),
        },
        burgundy: {
          DEFAULT: v("burgundy"),
          light: v("burgundy-light"),
          dark: v("burgundy-dark"),
        },
        navy: {
          DEFAULT: v("navy"),
          800: v("navy-800"),
          900: v("navy-900"),
          950: v("navy-950"),
        },
        teal: {
          50: v("teal-50"),
          100: v("teal-100"),
          200: v("teal-200"),
          300: v("teal-300"),
          400: v("teal-400"),
          500: v("teal-500"),
          600: v("teal-600"),
          700: v("teal-700"),
          800: v("teal-800"),
          900: v("teal-900"),
          950: v("teal-950"),
        },
        aqua: {
          DEFAULT: v("aqua"),
          light: v("aqua-light"),
          dark: v("aqua-dark"),
        },
        mist: v("mist"),
        warn: {
          DEFAULT: v("warn"),
          light: v("warn-light"),
          dark: v("warn-dark"),
          text: v("warn-text"),
        },
        alert: v("alert"),
        danger: { text: v("danger-text") },
        soil: v("soil"),
        disease: {
          healthy: v("d-healthy"),
          curl: v("d-curl"),
          spot: v("d-spot"),
          whitefly: v("d-whitefly"),
          yellowish: v("d-yellowish"),
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 60px -12px rgb(var(--aqua) / 0.4)",
        panel: "inset 0 1px 0 0 rgb(var(--mist) / 0.05)",
      },
      backgroundImage: {
        "grid-fade":
          "linear-gradient(to right, rgb(var(--mist) / 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--mist) / 0.05) 1px, transparent 1px)",
      },
      backgroundSize: {
        grid: "44px 44px",
      },
    },
  },
  plugins: [],
};

export default config;
