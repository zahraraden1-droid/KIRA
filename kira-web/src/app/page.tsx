"use client";

import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Cpu,
  Gamepad2,
  Plug,
  Sprout,
  Unplug,
} from "lucide-react";
import { useRobot } from "@/context/RobotContext";
import ConnectCard from "@/components/ConnectCard";
import PlantMonitorCard from "@/components/PlantMonitorCard";
import RobotStatus from "@/components/RobotStatus";
import SensorCard from "@/components/SensorCard";

const STEPS = [
  {
    icon: Cpu,
    title: "Nyalakan robot",
    body: "ESP32 Dev dan ESP32-CAM otomatis terhubung ke backend KIRA.",
  },
  {
    icon: Plug,
    title: "Hubungkan browser",
    body: "Masukkan password robot sekali, sesi aman tersimpan selama 12 jam.",
  },
  {
    icon: Gamepad2,
    title: "Pantau & kendalikan",
    body: "Lihat foto, kelembapan tanah, jarak depan/belakang, lalu gerakkan robot lewat tuas analog.",
  },
];

export default function HomePage() {
  const { status, disconnect } = useRobot();
  const connected = status === "connected";

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[620px] bg-grid-fade bg-grid opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-40 size-[520px] rounded-full bg-earth/10 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-48 size-[420px] rounded-full bg-teal-500/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-1/4 size-[360px] rounded-full bg-rose/10 blur-[120px]"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-10 lg:pt-16">
        <section className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-300/20 bg-teal-800/40 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-teal-200">
              <span className="size-1.5 rounded-full bg-aqua" aria-hidden="true" />
              Sekolah Adiwiyata
            </span>

            <h1 className="mt-6 text-balance font-display text-4xl font-bold leading-[1.04] text-mist sm:text-5xl lg:text-6xl">
              Tanaman sekolah,{" "}
              <span className="text-gradient-accent">dipantau</span> dari satu
              layar.
            </h1>

            <p className="mt-5 max-w-lg text-lg leading-relaxed text-mist/60">
              Lihat foto terakhir dari robot KIRA, cek kelembapan tanah dan
              jarak ultrasonik depan &amp; belakang, lalu kendalikan robotnya
              langsung dari browser.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {connected ? (
                <>
                  <Link
                    href="/controller"
                    className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-aqua to-aqua-light px-6 py-3 text-sm font-bold text-navy shadow-[0_18px_45px_-22px_rgb(var(--aqua)/0.9)] transition-all hover:-translate-y-0.5 hover:brightness-105"
                  >
                    <Gamepad2 className="size-4" aria-hidden="true" />
                    Buka controller
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                  <button
                    type="button"
                    onClick={disconnect}
                    className="inline-flex items-center gap-2 rounded-full border border-mist/15 px-5 py-3 text-sm font-semibold text-mist/80 transition-colors hover:border-mist/30 hover:text-mist"
                  >
                    <Unplug className="size-4" aria-hidden="true" />
                    Putuskan koneksi
                  </button>
                </>
              ) : (
                <>
                  <a
                    href="#akses-robot"
                    className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-aqua to-aqua-light px-6 py-3 text-sm font-bold text-navy shadow-[0_18px_45px_-22px_rgb(var(--aqua)/0.9)] transition-all hover:-translate-y-0.5 hover:brightness-105"
                  >
                    <Plug className="size-4" aria-hidden="true" />
                    Masukkan password
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                  <span className="text-sm text-mist/60">
                    Kartu koneksi ada di bawah — kamera terbuka setelah robot
                    terhubung.
                  </span>
                </>
              )}
            </div>

            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-mist/10 pt-6">
              <div>
                <dt className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-mist/55">
                  <Sprout className="size-3.5 text-teal-300" aria-hidden="true" />
                  Sensor
                </dt>
                <dd className="mt-1.5 font-display text-base font-semibold text-mist">
                  Tanah & servo
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-mist/55">
                  <Camera className="size-3.5 text-teal-300" aria-hidden="true" />
                  Kamera
                </dt>
                <dd className="mt-1.5 font-display text-base font-semibold text-mist">
                  Vision AI
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-mist/55">
                  <Cpu className="size-3.5 text-teal-300" aria-hidden="true" />
                  Motor
                </dt>
                <dd className="mt-1.5 font-display text-base font-semibold text-mist">
                  L298N · 2 motor
                </dd>
              </div>
            </dl>
          </div>

          <PlantMonitorCard />
        </section>

        <ConnectCard />

        <RobotStatus />

        <section className="mt-16 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <SensorCard />

          <div className="rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/85 via-navy/75 to-navy/90 p-6 shadow-panel">
            <h2 className="font-display text-lg font-bold text-mist">
              Cara kerja
            </h2>
            <p className="mt-1 text-sm text-mist/50">
              Tiga langkah dari robot menyala sampai siap dikendalikan.
            </p>

            <ol className="mt-5 space-y-4">
              {STEPS.map(({ icon: Icon, title, body }, i) => (
                <li key={title} className="flex gap-3">
                  <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl border border-earth/10 bg-gradient-to-br from-teal-800 to-kelp text-earth shadow-[inset_0_1px_0_rgb(var(--earth)/0.12)]">
                    <Icon className="size-4" aria-hidden="true" />
                    <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-navy font-mono text-[10px] font-bold text-earth ring-1 ring-earth/40">
                      {i + 1}
                    </span>
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-mist">{title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-mist/50">
                      {body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </div>
  );
}
