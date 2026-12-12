"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Camera, FlaskConical, Gamepad2, Home, Leaf, Lock } from "lucide-react";
import { useRobot } from "@/context/RobotContext";
import ConnectModal from "./ConnectModal";
import ConnectionBadge from "./ConnectionBadge";
import ThemeToggle from "./ThemeToggle";

export default function Navbar() {
  const pathname = usePathname();
  const { status } = useRobot();
  const [connectOpen, setConnectOpen] = useState(false);
  const locked = status !== "connected";

  const links = [
    { href: "/", label: "Beranda", icon: Home, locked: false },
    { href: "/controller", label: "Controller", icon: Gamepad2, locked },
    { href: "/camera", label: "Kamera", icon: Camera, locked },
    { href: "/kalibrasi", label: "Kalibrasi", icon: FlaskConical, locked },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-earth/10 bg-navy/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
        <Link href="/" className="group flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-earth via-earth-light to-olive text-kelp shadow-[0_10px_28px_-14px_rgb(var(--earth)/0.9)] ring-1 ring-earth/40 transition-transform group-hover:-rotate-6">
            <Leaf className="size-5" aria-hidden="true" />
          </span>
          <span className="font-display text-xl font-bold tracking-[0.08em] text-mist">
            KIRA
          </span>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="order-3 flex w-full gap-1 rounded-full border border-earth/10 bg-earth/[0.04] p-1 sm:order-2 sm:w-auto"
        >
          {links.map(({ href, label, icon: Icon, locked: isLocked }) => {
            const active = pathname === href;
            const shared =
              "flex flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 py-2 text-[13px] font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm";

            if (isLocked) {
              return (
                <button
                  key={href}
                  type="button"
                  onClick={() => setConnectOpen(true)}
                  title="Hubungkan robot dulu untuk membuka halaman ini"
                  aria-label={`${label} terkunci. Hubungkan robot untuk membuka.`}
                  className={`${shared} border border-transparent text-mist/35 hover:border-rose/30 hover:bg-rose/10 hover:text-earth`}
                >
                  <Icon className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
                  {label}
                  <Lock className="size-3.5 opacity-80" aria-hidden="true" />
                </button>
              );
            }

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`${shared} ${
                  active
                    ? "bg-gradient-to-r from-aqua to-aqua-light text-navy shadow-[0_10px_26px_-14px_rgb(var(--aqua)/0.9)]"
                    : "text-mist/60 hover:bg-earth/[0.06] hover:text-mist"
                }`}
              >
                <Icon className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="order-2 flex items-center gap-2 sm:order-3">
          <ThemeToggle />
          <ConnectionBadge />
        </div>
      </div>

      <ConnectModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
      />
    </header>
  );
}
