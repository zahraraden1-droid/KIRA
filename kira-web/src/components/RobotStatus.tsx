"use client";

import type { ReactNode } from "react";
import {
  Camera,
  Gauge,
  HeartPulse,
  Radar,
  Sprout,
  Wifi,
  Zap,
} from "lucide-react";
import { useRobot } from "@/context/RobotContext";

function motionLabel(left: number, right: number) {
  if (left === 0 && right === 0) return "Berhenti";
  if (left > 0 && right < 0) return "Belok kanan";
  if (left < 0 && right > 0) return "Belok kiri";
  if (left >= 0 && right >= 0) return "Maju";
  return "Mundur";
}

function StatCard({
  label,
  icon: Icon,
  value,
  unit,
  hint,
  children,
}: {
  label: string;
  icon: typeof Gauge;
  value: string;
  unit?: string;
  hint: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-earth/10 bg-gradient-to-b from-teal-900/85 via-navy/70 to-navy/90 p-4 shadow-panel">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-earth/25 to-transparent"
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">
          {label}
        </p>
        <Icon className="size-4 text-aqua" aria-hidden="true" />
      </div>
      <p className="mt-2 font-display text-3xl font-bold leading-none text-mist">
        {value}
        {unit && (
          <span className="ml-1 text-sm font-semibold text-mist/45">
            {unit}
          </span>
        )}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-mist/50">{hint}</p>
      {children}
    </div>
  );
}

/**
 * Ringkasan kecepatan, sensor, dan kondisi robot untuk beranda. Hanya
 * menampilkan telemetri live dari robot; sebelum ada data, kartu menunjukkan
 * status menunggu (tanpa angka karangan).
 */
export default function RobotStatus() {
  const { telemetry: t } = useRobot();
  const live = !!t;
  const waiting = "Menunggu telemetri robot";

  const left = t?.motorLeft ?? t?.motor ?? 0;
  const right = t?.motorRight ?? t?.motor ?? 0;
  const duty = Math.min(255, Math.max(Math.abs(left), Math.abs(right)));
  const speedPct = Math.round((duty / 255) * 100);
  const soil = t ? Math.round(t.soil) : undefined;
  const distance = !t || t.distanceValid === false ? undefined : t.distance;
  const ready = !!t?.robotPower && !!t?.camOnline;

  return (
    <section aria-labelledby="robot-status-title" className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="robot-status-title"
            className="font-display text-xl font-bold text-mist sm:text-2xl"
          >
            Kondisi <span className="text-gradient-accent">robot</span>
          </h2>
          <p className="mt-1 text-sm text-mist/50">
            Kecepatan, sensor tanah, jarak, dan status perangkat dari
            telemetri terakhir.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
            live
              ? "border-olive/40 bg-olive/15 text-earth"
              : "border-earth/15 bg-earth/[0.05] text-mist/55"
          }`}
        >
          <Zap className="size-3.5" aria-hidden="true" />
          {live ? "Live telemetry" : "Menunggu robot"}
        </span>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Kecepatan"
          icon={Gauge}
          value={live ? `${speedPct}%` : "—"}
          hint={live ? `${motionLabel(left, right)} · ${duty}/255 PWM` : waiting}
        >
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-mist/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-olive via-aqua to-earth transition-[width] duration-500"
              style={{ width: `${speedPct}%` }}
            />
          </div>
        </StatCard>

        <StatCard
          label="Kelembapan tanah"
          icon={Sprout}
          value={soil !== undefined ? `${soil}` : "—"}
          unit={soil !== undefined ? "%" : undefined}
          hint={t ? `ADC ${t.soilRaw} · sensor kapasitif` : waiting}
        >
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-mist/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-olive-dark via-olive to-earth transition-[width] duration-500"
              style={{ width: `${Math.max(0, Math.min(100, soil ?? 0))}%` }}
            />
          </div>
        </StatCard>

        <StatCard
          label="Jarak depan"
          icon={Radar}
          value={distance !== undefined ? `${distance}` : "—"}
          unit={distance !== undefined ? "cm" : undefined}
          hint={
            distance === undefined
              ? t
                ? "Sensor ultrasonik belum membaca"
                : waiting
              : distance <= 20
                ? "Terlalu dekat — robot berhenti"
                : distance <= 50
                  ? "Objek terdeteksi — pelan"
                  : "Jalur depan aman"
          }
        >
          <div className="mt-3 flex items-center gap-2 text-[11px] text-mist/45">
            <span className="rounded-full border border-alert/25 bg-alert/[0.07] px-2 py-0.5 text-danger-text">
              0–20
            </span>
            <span className="rounded-full border border-earth/20 bg-earth/[0.06] px-2 py-0.5">
              21–50
            </span>
            <span className="rounded-full border border-olive/25 bg-olive/10 px-2 py-0.5 text-earth/75">
              51+
            </span>
          </div>
        </StatCard>

        <StatCard
          label="Kondisi robot"
          icon={HeartPulse}
          value={!t ? "—" : ready ? "Siap" : "Standby"}
          hint={
            t
              ? `Mode ${t.mode === "auto" ? "otomatis" : "manual"} · ${t.rssi} dBm`
              : waiting
          }
        >
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                !t
                  ? "border-mist/10 bg-mist/[0.04] text-mist/50"
                  : t.robotPower
                    ? "border-olive/30 bg-olive/10 text-earth/80"
                    : "border-alert/25 bg-alert/[0.07] text-danger-text"
              }`}
            >
              <Zap className="size-3" aria-hidden="true" />
              Daya {!t ? "—" : t.robotPower ? "ON" : "OFF"}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                t?.camOnline
                  ? "border-olive/30 bg-olive/10 text-earth/80"
                  : "border-mist/10 bg-mist/[0.04] text-mist/50"
              }`}
            >
              <Camera className="size-3" aria-hidden="true" />
              Kamera {!t ? "—" : t.camOnline ? "siap" : "off"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-mist/10 bg-mist/[0.04] px-2 py-0.5 text-mist/55">
              <Wifi className="size-3" aria-hidden="true" />
              Sinyal
            </span>
          </div>
        </StatCard>
      </div>
    </section>
  );
}
