"use client";

import { CircleStop, Footprints, Radar, ShieldAlert, ShieldCheck } from "lucide-react";

/** Jangkauan tampilan meter (cm). */
const RANGE_CM = 150;
/** Di atas ambang ini objek dianggap masih aman. */
const WARN_CM = 50;

type Zone = "unknown" | "safe" | "warn" | "danger";

const CHIP: Record<Zone, string> = {
  unknown: "border-mist/10 bg-mist/[0.04] text-mist/50",
  safe: "border-teal-300/30 bg-teal-500/15 text-teal-200",
  warn: "border-warn/40 bg-warn/10 text-warn-text",
  danger: "border-alert/40 bg-alert/10 text-danger-text",
};

const BAR: Record<Zone, string> = {
  unknown: "bg-mist/20",
  safe: "bg-gradient-to-r from-teal-500 to-teal-300",
  warn: "bg-gradient-to-r from-warn-dark via-warn to-warn-light",
  danger: "bg-gradient-to-r from-alert/70 to-alert",
};

const LABEL: Record<Zone, string> = {
  unknown: "Tanpa data",
  safe: "Jalan",
  warn: "Pelan",
  danger: "Berhenti",
};

const CAPTION: Record<Zone, string> = {
  unknown: "Menunggu pantulan ultrasonik.",
  safe: "Jalur di depan robot terpantau jelas.",
  warn: "Ada objek di depan, kurangi kecepatan.",
  danger: "Objek sangat dekat — jangan maju.",
};

const CAPTION_REAR: Record<Zone, string> = {
  unknown: "Menunggu pantulan ultrasonik belakang.",
  safe: "Area belakang robot terpantau jelas.",
  warn: "Ada objek di belakang, hati-hati mundur.",
  danger: "Objek sangat dekat di belakang — berhenti mundur.",
};

function zoneOf(known: boolean, distance: number, threshold: number): Zone {
  if (!known) return "unknown";
  if (distance <= threshold) return "danger";
  if (distance <= WARN_CM) return "warn";
  return "safe";
}

interface Props {
  /** Jarak objek di depan (cm). */
  distance?: number;
  /** false bila sensor tidak menerima pantulan. */
  valid?: boolean;
  /** Ambang "bahaya" dari firmware (default 20 cm). */
  threshold?: number;
  /** Versi ringkas untuk kartu di beranda. */
  compact?: boolean;
  /** Sisi robot yang diukur (default depan). */
  side?: "depan" | "belakang";
}

/**
 * Meter jarak HC-SR04 dengan skala 0 → 150 cm.
 *
 * Semakin besar jarak, semakin panjang bar (150 cm = jalur masih aman).
 * Semakin dekat objek, bar memendek dan berubah merah — 0–20 cm berarti
 * robot harus berhenti. Ini memperbaiki tampilan lama yang terbalik.
 */
export default function ProximityMeter({
  distance,
  valid,
  threshold = 20,
  compact = false,
  side = "depan",
}: Props) {
  const captions = side === "belakang" ? CAPTION_REAR : CAPTION;
  const known =
    valid === true &&
    typeof distance === "number" &&
    Number.isFinite(distance) &&
    distance >= 0;
  const cm = known ? Math.max(0, Math.min(RANGE_CM, Math.round(distance))) : 0;
  const zone = zoneOf(known, cm, threshold);
  const pct = known ? Math.max(2, (cm / RANGE_CM) * 100) : 0;
  const thresholdPct = Math.min(100, (threshold / RANGE_CM) * 100);
  const ZoneIcon =
    zone === "danger"
      ? CircleStop
      : zone === "warn"
        ? ShieldAlert
        : zone === "safe"
          ? ShieldCheck
          : Radar;
  const ActionIcon = zone === "safe" ? Footprints : CircleStop;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p
            className={`font-display font-bold leading-none text-mist ${
              compact ? "text-3xl" : "text-4xl"
            }`}
          >
            {known ? cm : "—"}
            <span className="ml-1 text-base font-semibold text-mist/50">
              cm
            </span>
          </p>
          <p className="mt-1.5 text-sm text-mist/60">{captions[zone]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${CHIP[zone]}`}
          >
            <ZoneIcon className="size-3.5" aria-hidden="true" />
            {LABEL[zone]}
          </span>
          {known && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${
                zone === "safe"
                  ? "bg-teal-500/15 text-teal-200"
                  : zone === "warn"
                    ? "bg-aqua/10 text-aqua-light"
                    : "bg-alert/10 text-danger-text"
              }`}
            >
              <ActionIcon className="size-3" aria-hidden="true" />
              {zone === "safe" ? "Boleh jalan" : zone === "warn" ? "Pelan" : "Stop"}
            </span>
          )}
        </div>
      </div>

      <div
        className={`relative w-full overflow-hidden rounded-full bg-mist/10 ${
          compact ? "mt-3 h-2" : "mt-5 h-2.5"
        }`}
        role="meter"
        aria-label={`Jarak objek di ${side} robot`}
        aria-valuemin={0}
        aria-valuemax={RANGE_CM}
        aria-valuenow={known ? cm : undefined}
        aria-valuetext={
          known
            ? `${cm} sentimeter, ${LABEL[zone].toLowerCase()}`
            : "Tidak ada data"
        }
      >
        {/* Zona skala: merah dekat, amber hati-hati, hijau aman. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full opacity-50"
          style={{
            background:
              "linear-gradient(to right, rgb(var(--alert) / 0.6) 0%, rgb(var(--alert) / 0.6) 13.33%, rgb(var(--warn) / 0.55) 13.33%, rgb(var(--warn) / 0.55) 33.33%, rgb(var(--teal-500) / 0.5) 33.33%, rgb(var(--teal-500) / 0.5) 100%)",
          }}
        />
        {/* Panjang bar mengikuti jarak: 0 cm pendek, 150 cm penuh. */}
        <div
          className={`relative h-full rounded-full transition-[width] duration-500 ${BAR[zone]}`}
          style={{ width: `${pct}%` }}
        />
        {/* Garis ambang berhenti (default 20 cm). */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-mist/45"
          style={{ left: `${thresholdPct}%` }}
        />
        {known && (
          <span
            aria-hidden="true"
            className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-navy bg-mist shadow-[0_0_0_3px_rgb(var(--mist)/0.2)]"
            style={{ left: `${pct}%` }}
          />
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-mist/40">
        <span className={known && cm <= threshold ? "text-danger-text" : undefined}>
          0 · stop
        </span>
        <span>{threshold} cm</span>
        <span>{WARN_CM} cm</span>
        <span className={known && cm > WARN_CM ? "text-teal-200" : undefined}>
          150 · jalan
        </span>
      </div>
    </div>
  );
}
