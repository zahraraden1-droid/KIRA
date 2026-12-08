import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /*
         * Satu keluarga warna: hijau hutan dalam + tulang/parchment + satu aksen
         * kuningan hangat. Sengaja dibatasi agar tampilan terasa tenang & mahal.
         */
        ink: {
          DEFAULT: "#12160F",
          800: "#171C12",
          900: "#12160F",
          950: "#0B0E08",
        },
        olive: {
          50: "#EEEDE0",
          100: "#DEDDC9",
          200: "#C4C6AA",
          300: "#A4AC86",
          400: "#8A936E",
          500: "#6E7651",
          600: "#565E40",
          700: "#414833",
          800: "#333D29",
          900: "#262E1E",
          950: "#1A2015",
        },
        gold: {
          DEFAULT: "#A68A64",
          light: "#B6AD90",
          dark: "#7F4F24",
        },
        cream: "#EDE9DC",
        alert: "#BC5A3C",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 0 60px -12px rgba(166, 138, 100, 0.4)",
        panel: "inset 0 1px 0 0 rgba(237, 233, 220, 0.05)",
      },
      backgroundImage: {
        "grid-fade":
          "linear-gradient(to right, rgba(237, 233, 220, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(237, 233, 220, 0.05) 1px, transparent 1px)",
      },
      backgroundSize: {
        grid: "44px 44px",
      },
    },
  },
  plugins: [],
};

export default config;
