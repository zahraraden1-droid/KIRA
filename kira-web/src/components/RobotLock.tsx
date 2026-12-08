"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, LockKeyhole, Plug, ShieldCheck } from "lucide-react";
import ConnectModal from "./ConnectModal";

interface Props {
  /** Nama fitur yang terkunci, mis. "controller" atau "kamera". */
  feature: string;
  /** Penjelasan singkat kenapa fitur ini butuh koneksi. */
  description: string;
}

/**
 * Gerbang akses untuk halaman yang hanya boleh dipakai setelah robot
 * terhubung. Tombol di sini membuka modal koneksi langsung, jadi pengguna
 * tidak perlu bolak-balik ke beranda.
 */
export default function RobotLock({ feature, description }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative mx-auto flex min-h-[72vh] max-w-xl flex-col items-center justify-center px-4 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-olive/20 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose/15 blur-[90px]"
      />

      <div className="relative w-full overflow-hidden rounded-[2rem] border border-earth/15 bg-gradient-to-br from-kelp via-kelp/90 to-burgundy/70 p-7 text-center shadow-[0_35px_100px_-45px_rgb(var(--burgundy))] sm:p-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-earth/50 to-transparent"
        />

        <span className="mx-auto flex size-16 items-center justify-center rounded-2xl border border-earth/20 bg-earth/10 text-earth shadow-[0_0_50px_-15px_rgb(var(--earth)/0.55)]">
          <LockKeyhole className="size-7" aria-hidden="true" />
        </span>

        <p className="mt-5 flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-earth/55">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Akses terkunci
        </p>
        <h1 className="mt-2 text-balance font-display text-2xl font-bold text-earth sm:text-3xl">
          Hubungkan robot untuk membuka {feature}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-earth/60">
          {description}
        </p>

        <div className="mx-auto mt-5 flex max-w-sm flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-earth/15 bg-earth/5 px-2.5 py-1 text-earth/65">
            <LockKeyhole className="size-3" aria-hidden="true" />
            {feature} terkunci
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-earth/15 bg-earth/5 px-2.5 py-1 text-earth/65">
            <ShieldCheck className="size-3" aria-hidden="true" />
            Login sekali untuk semua fitur
          </span>
        </div>

        <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-earth px-6 py-3 text-sm font-bold text-kelp shadow-[0_16px_40px_-18px_rgb(var(--earth)/0.8)] transition-all hover:-translate-y-0.5 hover:bg-earth-light sm:w-auto"
          >
            <Plug className="size-4" aria-hidden="true" />
            Hubungkan robot
          </button>
          <Link
            href="/"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-earth/20 px-5 py-3 text-sm font-semibold text-earth/75 transition-colors hover:border-earth/40 hover:bg-earth/5 hover:text-earth sm:w-auto"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Beranda
          </Link>
        </div>

        <p className="mt-5 text-[11px] leading-relaxed text-earth/40">
          Sesi aman tersimpan selama 12 jam setelah password robot dimasukkan.
        </p>
      </div>

      <ConnectModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
