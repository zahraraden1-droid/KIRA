"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownUp,
  Cog,
  Radar,
  Radio,
  Sprout,
  Wifi,
} from "lucide-react";
import { API_URL } from "@/lib/robot-client";
import { useRobot } from "@/context/RobotContext";
import ProximityMeter from "@/components/ProximityMeter";
import { DEMO_TELEMETRY } from "@/lib/demo";
import type { RobotTelemetry } from "@/lib/types";

const POLL_MS = 5000;
/** Ambang "bahaya" HC-SR04 di firmware (cm). */
const OBSTACLE_CM = 20;
const REAR_STOP_CM = 20;

function Bar({ value, tone }: { value: number; tone: string }) {
  const safe = Math.max(0, Math.min(100, value));
  return (
    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-mist/10">
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${tone}`}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}

/** Kartu ringkas kondisi sensor: kelembapan tanah, driver motor L298N, jarak ultrasonik depan/belakang, dan status kamera. */
export default function SensorCard() {
  const { telemetry } = useRobot();
  const [polled, setPolled] = useState<RobotTelemetry | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!API_URL) return;
    let alive = true;

    const load = async () => {
      try {
        const res = await fetch(`${API_URL}/api/telemetry/latest`, {
          cache: "no-store",
        });
        if (!alive) return;
        if (res.status === 204) {
          setPolled(null);
          setOffline(true);
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        setPolled((await res.json()) as RobotTelemetry);
        setOffline(false);
      } catch {
        if (alive) setOffline(true);
      }
    };

    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Saat terhubung, pakai telemetry live dari WebSocket (tiap ~2 detik).
  const demo = !API_URL && !telemetry;
  const data =
    telemetry ?? polled ?? (demo ? DEMO_TELEMETRY : null);

  const soil = data?.soil ?? 0;
  const left = data?.motorLeft ?? data?.motor ?? 0;
  const right = data?.motorRight ?? data?.motor ?? 0;
  const leftTarget = data?.motorLeftTarget ?? data?.motorTarget ?? 0;
  const rightTarget = data?.motorRightTarget ?? data?.motorTarget ?? 0;
  const motorDuty = Math.min(255, Math.max(Math.abs(left), Math.abs(right)));
  const signed = (value: number) => `${value > 0 ? "+" : ""}${value}`;
  const motorText = !data
    ? "—"
    : left === 0 && right === 0
      ? "Berhenti"
      : left > 0 && right < 0
        ? "Belok kanan"
        : left < 0 && right > 0
          ? "Belok kiri"
          : left >= 0 && right >= 0
            ? `Maju ${Math.max(left, right)}`
            : `Mundur ${Math.max(Math.abs(left), Math.abs(right))}`;

  return (
    <section
      aria-labelledby="sensor-title"
      className="overflow-hidden rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/85 via-navy/70 to-navy/90 p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="sensor-title"
            className="font-display text-lg font-bold text-mist"
          >
            Kondisi kebun
          </h2>
          <p className="mt-0.5 text-sm text-mist/50">
            Pembacaan terakhir dari node ESP32.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
            data
              ? demo
                ? "border-earth/15 bg-earth/[0.05] text-mist/60"
                : "border-olive/35 bg-olive/15 text-earth"
              : "border-mist/10 bg-mist/[0.04] text-mist/50"
          }`}
        >
          <Radio
            className={`size-3.5 ${data ? "" : "opacity-40"}`}
            aria-hidden="true"
          />
          {demo
            ? "Contoh data"
            : data
              ? "Live"
              : offline
                ? "Menunggu robot"
                : "Memuat..."}
        </span>
      </div>

      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-mist/5 bg-navy/40 p-4">
          <dt className="flex items-center gap-1.5 text-sm text-mist/50">
            <Sprout className="size-4 text-soil" aria-hidden="true" />
            Kelembapan tanah
          </dt>
          <dd className="mt-1 font-display text-3xl font-bold text-mist">
            {data ? `${Math.round(soil)}%` : "—"}
          </dd>
          <Bar
            value={soil}
            tone="bg-gradient-to-r from-aqua-dark via-aqua to-aqua-light"
          />
          <p className="mt-2 text-xs text-mist/50">
            {data ? `ADC ${data.soilRaw}` : "Menunggu data sensor"}
          </p>
        </div>

        <div className="rounded-2xl border border-mist/5 bg-navy/40 p-4">
          <dt className="flex items-center gap-1.5 text-sm text-mist/50">
            <Cog className="size-4 text-teal-300" aria-hidden="true" />
            Driver motor L298N
          </dt>
          <dd className="mt-1 font-display text-3xl font-bold text-mist">
            {motorText}
          </dd>
          <Bar
            value={(motorDuty / 255) * 100}
            tone={
              left < 0 || right < 0
                ? "bg-gradient-to-r from-alert/70 to-alert"
                : "bg-gradient-to-r from-teal-500 to-teal-300"
            }
          />
          <p className="mt-2 text-xs text-mist/50">
            L298N &middot; 2 motor &middot; L {data ? signed(left) : "—"} / R{" "}
            {data ? signed(right) : "—"}
          </p>
        </div>
      </dl>

      <div className="mt-4 rounded-2xl border border-mist/5 bg-navy/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm text-mist/50">
            <Radar className="size-4 text-teal-300" aria-hidden="true" />
            Jarak objek &middot; HC-SR04
          </p>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-mist/35">
            0–150 cm &middot; dekat = berhenti
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-mist/[0.06] bg-mist/[0.02] p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
                Ultrasonik depan
              </p>
              <ArrowDownUp
                className="size-3.5 text-teal-300"
                aria-hidden="true"
              />
            </div>
            <ProximityMeter
              compact
              distance={data?.distance}
              valid={data?.distanceValid}
              threshold={OBSTACLE_CM}
              side="depan"
            />
          </div>

          <div className="rounded-2xl border border-mist/[0.06] bg-mist/[0.02] p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
                Ultrasonik belakang
              </p>
              <ArrowDownUp
                className="size-3.5 rotate-180 text-teal-300"
                aria-hidden="true"
              />
            </div>
            <ProximityMeter
              compact
              distance={data?.rearDistance}
              valid={data?.rearDistanceValid}
              threshold={REAR_STOP_CM}
              side="belakang"
            />
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-mist/45">
          Skala jarak: 0–20 cm robot berhenti, 21–50 cm pelan, di atas 50 cm
          jalur aman. Sensor depan mencegah tabrakan; sensor belakang
          menghentikan mundur dan menurunkan probe saat pot terdeteksi.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-mist/[0.07] pt-4 text-center text-xs text-mist/55 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <div className="font-mono text-sm font-semibold text-mist">
            {data ? `${data.ch0}°` : "—"}
          </div>
          Servo CH0
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-mist">
            {data ? `${data.ch1}°` : "—"}
          </div>
          Servo CH1
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-aqua">
            {data ? `${data.ch2}°` : "—"}
          </div>
          Probe CH2
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-mist">
            {data
              ? `${signed(leftTarget)} / ${signed(rightTarget)}`
              : "—"}
          </div>
          Target kiri / kanan
        </div>
        <div>
          <div className="flex items-center justify-center gap-1 font-semibold text-mist">
            <Wifi className="size-3" aria-hidden="true" />
            {data ? (data.camOnline ? "Kamera siap" : "Kamera off") : "—"}
          </div>
          {data?.camArmed && data.camTarget
            ? `Target: ${data.camTarget}`
            : "Status kamera"}
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-mist">
            {data ? `${Math.round(data.rssi)} dBm` : "—"}
          </div>
          Sinyal robot
        </div>
      </div>
    </section>
  );
}
