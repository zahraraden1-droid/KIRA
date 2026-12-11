"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Gamepad2,
  KeyRound,
  LockKeyhole,
  Plug,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import { useRobot } from "@/context/RobotContext";
import { API_URL } from "@/lib/robot-client";

/**
 * Kartu password di tengah beranda. Ini gerbang utama sebelum halaman
 * Controller dan Kamera bisa dipakai.
 */
export default function ConnectCard() {
  const { status, connect, disconnect, error } = useRobot();
  const [password, setPassword] = useState("");
  const connected = status === "connected";
  const connecting = status === "connecting";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || connecting) return;
    const ok = await connect(password);
    if (ok) setPassword("");
  };

  return (
    <section
      id="akses-robot"
      aria-labelledby="connect-card-title"
      className="relative mx-auto mt-16 w-full max-w-lg scroll-mt-24 px-1"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-olive/20 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose/10 blur-[80px]"
      />

      <div className="relative overflow-hidden rounded-[2rem] border border-earth/15 bg-gradient-to-b from-teal-900/95 via-navy/90 to-navy-950/95 p-6 shadow-[0_35px_100px_-45px_rgb(var(--burgundy))] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-earth/55 to-transparent"
        />

        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-earth/20 bg-earth/10 text-earth shadow-[0_0_45px_-16px_rgb(var(--earth)/0.6)]">
            {connected ? (
              <ShieldCheck className="size-5" aria-hidden="true" />
            ) : (
              <LockKeyhole className="size-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-earth/55">
              Akses robot
            </p>
            <h2
              id="connect-card-title"
              className="font-display text-2xl font-bold text-mist"
            >
              {connected ? "Robot terhubung" : "Hubungkan robot"}
            </h2>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              connected
                ? "border-olive/40 bg-olive/15 text-earth"
                : "border-earth/15 bg-earth/[0.05] text-earth/60"
            }`}
          >
            {connected ? "Aktif" : "Terkunci"}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-mist/55">
          {connected
            ? "Sesi aman aktif. Kontrol, kamera, dan seluruh sensor robot sudah bisa diakses."
            : "Masukkan password robot KIRA untuk mengaktifkan kontrol dan membuka kamera. Controller dan kamera tetap terkunci sampai robot terhubung."}
        </p>

        {connected ? (
          <div className="mt-5">
            <div className="flex items-start gap-2.5 rounded-2xl border border-olive/25 bg-olive/10 px-4 py-3">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-earth"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-earth">
                  Koneksi aman tersimpan 12 jam
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-mist/55">
                  Kamu bisa berpindah halaman tanpa memasukkan password lagi.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Link
                href="/controller"
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-aqua to-aqua-light px-5 py-3 text-sm font-bold text-navy shadow-[0_16px_40px_-20px_rgb(var(--aqua)/0.9)] transition-all hover:-translate-y-0.5 hover:brightness-105"
              >
                <Gamepad2 className="size-4" aria-hidden="true" />
                Buka controller
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                href="/camera"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-earth/20 bg-earth/[0.05] px-5 py-3 text-sm font-semibold text-earth/80 transition-colors hover:border-earth/40 hover:bg-earth/10 hover:text-earth"
              >
                <Camera className="size-4" aria-hidden="true" />
                Buka kamera
              </Link>
            </div>

            <button
              type="button"
              onClick={disconnect}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-mist/50 transition-colors hover:bg-mist/5 hover:text-mist/80"
            >
              <Unplug className="size-4" aria-hidden="true" />
              Putuskan koneksi
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5">
            <label
              htmlFor="home-robot-password"
              className="text-sm font-medium text-mist/70"
            >
              Password robot
            </label>
            <div className="relative mt-1.5">
              <KeyRound
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mist/35"
                aria-hidden="true"
              />
              <input
                id="home-robot-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "home-connect-error" : undefined}
                className="w-full rounded-xl border border-earth/15 bg-navy/60 py-3 pl-9 pr-3 text-mist outline-none transition-colors placeholder:text-mist/25 focus:border-aqua/60"
              />
            </div>
            {error && (
              <p
                id="home-connect-error"
                className="mt-2 text-sm text-danger-text"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!password || connecting || !API_URL}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-aqua to-aqua-light px-6 py-3 text-sm font-bold text-navy shadow-[0_18px_45px_-22px_rgb(var(--aqua)/0.9)] transition-all hover:-translate-y-0.5 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            >
              <Plug className="size-4" aria-hidden="true" />
              {connecting ? "Menghubungkan…" : "Hubungkan robot"}
              {!connecting && (
                <ArrowRight className="size-4" aria-hidden="true" />
              )}
            </button>

            {!API_URL && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-alert/30 bg-alert/10 px-3 py-2 text-xs leading-relaxed text-danger-text"
              >
                Alamat backend KIRA belum dikonfigurasi (
                <code className="font-mono">NEXT_PUBLIC_API_URL</code>). Hubungi
                admin sistem.
              </p>
            )}

            <p className="mt-3 text-[11px] leading-relaxed text-mist/40">
              Password hanya dikirim ke robot KIRA. Sesi berakhir otomatis
              setelah 12 jam.
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
