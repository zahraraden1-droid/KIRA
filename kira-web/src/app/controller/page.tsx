"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Camera,
  FileJson,
  Hand,
  Lock,
  Map as MapIcon,
  Power,
  PowerOff,
  Radar,
  ScanEye,
  ShieldAlert,
  Smartphone,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { useRobot } from "@/context/RobotContext";
import AnalogStick from "@/components/controller/AnalogStick";
import ProbeControl from "@/components/controller/ProbeControl";
import RobotSchematic from "@/components/controller/RobotSchematic";
import ProximityMeter from "@/components/ProximityMeter";
import { describeCommand } from "@/lib/format";
import {
  API_URL,
  deleteMapping,
  fetchMapping,
  robotClient,
  uploadMapping,
} from "@/lib/robot-client";
import type { CamStatus } from "@/lib/cam";
import type {
  CameraDir,
  MappingPayload,
  MoveDir,
  RobotCommand,
  RobotMode,
} from "@/lib/types";

interface LogEntry {
  id: number;
  text: string;
  time: string;
}

/** Ambang "bahaya" HC-SR04 (sama dengan OBSTACLE_CM di firmware). */
const OBSTACLE_CM = 20;

const rangeStyle = (value: number): CSSProperties =>
  ({ "--range-progress": `${(value / 180) * 100}%` }) as CSSProperties;

const clampAngle = (value: number) =>
  Math.min(180, Math.max(0, Math.round(value)));

export default function ControllerPage() {
  const { status, send, telemetry } = useRobot();
  const [log, setLog] = useState<LogEntry[]>([]);
  const [target, setTarget] = useState("*");
  const [aiArmed, setAiArmed] = useState(false);
  const [angles, setAngles] = useState<[number, number, number]>([90, 90, 90]);
  const [mode, setMode] = useState<RobotMode>("manual");
  const [mapping, setMapping] = useState<MappingPayload | null>(null);
  const [mappingBusy, setMappingBusy] = useState(false);
  const [mappingMsg, setMappingMsg] = useState<string | null>(null);
  const mappingInput = useRef<HTMLInputElement>(null);
  const modeAt = useRef(0);
  const servoAt = useRef(0);
  const lastMoveDir = useRef<MoveDir | null>(null);
  const lastMoveLogAt = useRef(0);
  const connected = status === "connected";
  const autoActive = mode === "auto";

  // Status relay daya robot (dilaporkan ESP32-CAM; controller mati total saat OFF)
  const [camPower, setCamPower] = useState<CamStatus | null>(null);
  const [powerWait, setPowerWait] = useState<boolean | null>(null);
  const robotOn = camPower?.power ?? telemetry?.robotPower ?? false;
  const camOnline = !!telemetry?.camOnline || camPower !== null;

  const motorLeft = telemetry?.motorLeft ?? telemetry?.motor ?? 0;
  const motorRight = telemetry?.motorRight ?? telemetry?.motor ?? 0;

  useEffect(() => {
    if (!connected) return;
    let alive = true;
    const t = robotClient.getToken();
    if (t) {
      fetch(`${API_URL}/api/cam/state`, {
        headers: { Authorization: `Bearer ${t}` },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { status?: CamStatus } | null) => {
          if (alive && d?.status) setCamPower(d.status);
        })
        .catch(() => {});
    }
    const off = robotClient.onMessage((msg) => {
      if (msg.type === "cam_status") {
        const st = (msg as { status?: CamStatus }).status;
        if (st) setCamPower(st);
      }
    });
    return () => {
      alive = false;
      off();
    };
  }, [connected]);

  // Mode berasal dari telemetry firmware. Jangan timpa sesaat setelah user
  // menekan tombol supaya toggle tidak "berkedip" menunggu round-trip.
  useEffect(() => {
    if (!telemetry?.mode) return;
    if (Date.now() - modeAt.current < 2500) return;
    setMode(telemetry.mode);
  }, [telemetry?.mode]);

  // Muat mapping aktif + ikuti perubahan dari tab lain / upload.
  useEffect(() => {
    if (!connected) return;
    let alive = true;
    const refresh = () => {
      fetchMapping()
        .then((data) => {
          if (alive) setMapping(data);
        })
        .catch(() => {});
    };
    refresh();
    const off = robotClient.onMessage((msg) => {
      if (msg.type === "mapping_updated") refresh();
    });
    return () => {
      alive = false;
      off();
    };
  }, [connected]);

  // Sinkronkan sudut servo dari telemetry, kecuali sesaat setelah user
  // menggeser slider supaya posisi tidak "berkedip".
  useEffect(() => {
    if (!telemetry) return;
    if (Date.now() - servoAt.current < 1500) return;
    setAngles([
      clampAngle(telemetry.ch0),
      clampAngle(telemetry.ch1),
      clampAngle(telemetry.ch2),
    ]);
  }, [telemetry]);

  // Hentikan indikator "menunggu" saat status relay sudah sesuai perintah (atau 6 dtk)
  useEffect(() => {
    if (powerWait === null) return;
    if (robotOn === powerWait) {
      setPowerWait(null);
      return;
    }
    const id = setTimeout(() => setPowerWait(null), 6000);
    return () => clearTimeout(id);
  }, [powerWait, robotOn]);

  const dispatch = useCallback(
    (cmd: RobotCommand, log = true) => {
      send(cmd);
      if (!log) return;
      const time = new Date().toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
      });
      setLog((prev) =>
        [
          { id: Date.now() + Math.random(), text: describeCommand(cmd), time },
          ...prev,
        ].slice(0, 8)
      );
    },
    [send]
  );

  const changeMode = useCallback(
    (next: RobotMode) => {
      modeAt.current = Date.now();
      setMode(next);
      if (next === "manual") dispatch({ type: "move", dir: "stop" }, false);
      dispatch({ type: "mode", mode: next });
    },
    [dispatch]
  );

  const onPickMapping = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setMappingBusy(true);
    setMappingMsg(null);
    try {
      const data = await uploadMapping(file);
      setMapping(data);
      setMappingMsg(
        `Mapping "${data.meta.filename}" aktif · ${data.meta.steps} langkah.`
      );
    } catch (e) {
      setMappingMsg(
        e instanceof Error ? e.message : "Gagal mengunggah mapping."
      );
    } finally {
      setMappingBusy(false);
      if (mappingInput.current) mappingInput.current.value = "";
    }
  }, []);

  const onDeleteMapping = useCallback(async () => {
    setMappingBusy(true);
    setMappingMsg(null);
    try {
      await deleteMapping();
      setMapping(null);
      setMappingMsg(
        "Mapping dihapus. Mode otomatis kembali memakai patroli ultrasonik."
      );
    } catch (e) {
      setMappingMsg(
        e instanceof Error ? e.message : "Gagal menghapus mapping."
      );
    } finally {
      setMappingBusy(false);
    }
  }, []);

  const onMove = useCallback(
    (dir: MoveDir, speed?: number) => {
      const now = Date.now();
      const shouldLog =
        dir === "stop" ||
        dir !== lastMoveDir.current ||
        now - lastMoveLogAt.current > 1500;
      lastMoveDir.current = dir;
      if (shouldLog) lastMoveLogAt.current = now;
      dispatch({ type: "move", dir, speed }, shouldLog);
    },
    [dispatch]
  );

  const setAngle = useCallback((index: 0 | 1 | 2, value: number) => {
    const next = clampAngle(value);
    setAngles((prev) => {
      const out: [number, number, number] = [...prev];
      out[index] = next;
      return out;
    });
  }, []);

  const commitAngle = useCallback(
    (index: 0 | 1 | 2, value: number) => {
      servoAt.current = Date.now();
      const next = clampAngle(value);
      if (index === 0) dispatch({ type: "servo", ch0: next });
      else if (index === 1) dispatch({ type: "servo", ch1: next });
      else dispatch({ type: "servo", ch2: next });
    },
    [dispatch]
  );

  const stepCamera = useCallback(
    (dir: CameraDir) => {
      servoAt.current = Date.now();
      dispatch({ type: "camera", dir });
    },
    [dispatch]
  );

  // Pastikan robot berhenti saat meninggalkan halaman controller
  useEffect(() => {
    return () => send({ type: "move", dir: "stop" });
  }, [send]);

  if (!connected) {
    return (
      <div className="relative mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 py-20 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold/10 blur-[100px]"
        />
        <span className="relative flex size-16 items-center justify-center rounded-2xl border border-gold/20 bg-olive-900 text-gold shadow-glow">
          <Lock className="size-7" aria-hidden="true" />
        </span>
        <h1 className="relative mt-6 font-display text-2xl font-bold text-cream">
          Hubungkan robot dulu
        </h1>
        <p className="relative mt-2 text-cream/55">
          Controller hanya aktif saat robot terhubung. Kembali ke beranda lalu
          tekan Hubungkan robot.
        </p>
        <Link
          href="/"
          className="relative mt-6 rounded-full bg-gold px-6 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-gold-light"
        >
          Ke beranda
        </Link>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-0 size-[420px] rounded-full bg-olive-500/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-40 size-[380px] rounded-full bg-gold/10 blur-[130px]"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-8 sm:pt-10">
        <header>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
              Kontrol langsung
            </p>
            <span className="inline-flex items-center gap-2 rounded-full border border-olive-300/30 bg-olive-500/15 px-2.5 py-1 text-[11px] font-semibold text-olive-200">
              <Activity className="size-3.5" aria-hidden="true" />
              Siap dikendalikan
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-cream/10 bg-cream/[0.04] px-2.5 py-1 text-[11px] font-semibold text-cream/55">
              <Smartphone className="size-3.5 text-gold" aria-hidden="true" />
              Kokpit landscape
            </span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold text-cream sm:text-4xl">
            Controller robot
          </h1>
          <p className="mt-2 max-w-2xl text-cream/55">
            Geser tuas ke arah maju atau mundur. Tuas mengunci di posisi
            terakhir, jadi motor terus berjalan sampai tombol Berhenti ditekan.
            Di laptop bisa pakai panah/WASD, Escape untuk berhenti.
          </p>
        </header>

        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-gold/20 bg-gold/[0.07] px-4 py-3 text-xs leading-relaxed text-gold-light sm:hidden">
          <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Putar HP ke mode <strong>landscape</strong> agar tuas motor dan
            panel servo tanah tampil berdampingan seperti kokpit.
          </p>
        </div>

        <section className="mt-6 overflow-hidden rounded-[2rem] border border-olive-300/15 bg-gradient-to-br from-olive-900/85 via-ink/75 to-ink/95 shadow-[0_30px_90px_-50px_rgba(0,0,0,0.95)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/[0.07] px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
                <Bot className="size-5 text-gold" aria-hidden="true" />
                Kokpit kendali
              </h2>
              <p className="mt-0.5 text-sm text-cream/50">
                Motor di kiri, servo tanah di kanan, visual robot di tengah.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  autoActive
                    ? "border-gold/40 bg-gold/10 text-gold-light"
                    : "border-olive-300/30 bg-olive-500/15 text-olive-200"
                }`}
              >
                {autoActive ? (
                  <Bot className="size-3.5" aria-hidden="true" />
                ) : (
                  <Hand className="size-3.5" aria-hidden="true" />
                )}
                {autoActive ? "Otomatis" : "Manual"}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  robotOn
                    ? "border-olive-300/30 bg-olive-500/15 text-olive-200"
                    : "border-alert/30 bg-alert/10 text-red-300"
                }`}
              >
                <Power className="size-3.5" aria-hidden="true" />
                {robotOn ? "Daya ON" : "Daya OFF"}
              </span>
            </div>
          </div>

          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.2fr)_minmax(0,0.92fr)]">
            {/* Tuas motor */}
            <div className="order-1 flex flex-col rounded-2xl border border-cream/[0.07] bg-ink/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-cream">
                  Gerak motor
                </h3>
                <span className="hidden rounded-full border border-cream/10 bg-ink/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-cream/45 lg:inline-block">
                  L298N · 2 motor
                </span>
              </div>
              <div className="mt-3 flex flex-1 flex-col items-center justify-center">
                <AnalogStick onMove={onMove} disabled={autoActive} />
              </div>
            </div>

            {/* Visual robot */}
            <div className="order-3 rounded-2xl border border-cream/[0.07] bg-ink/35 p-4 sm:col-span-2 md:order-2 md:col-span-1">
              <RobotSchematic
                left={motorLeft}
                right={motorRight}
                frontDistance={telemetry?.distance}
                frontValid={telemetry?.distanceValid}
                rearDistance={telemetry?.rearDistance}
                rearValid={telemetry?.rearDistanceValid}
                probeAngle={angles[2]}
                cameraTilt={angles[0]}
                cameraPan={angles[1]}
                mode={mode}
                power={robotOn}
                autoState={telemetry?.autoState}
              />
            </div>

            {/* Servo kamera + probe tanah */}
            <div className="order-2 flex flex-col rounded-2xl border border-cream/[0.07] bg-ink/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-cream">
                  Servo &amp; probe
                </h3>
                <span className="hidden rounded-full border border-cream/10 bg-ink/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-cream/45 lg:inline-block">
                  PCA9685
                </span>
              </div>

              <div className="mt-4">
                <ProbeControl
                  value={angles[2]}
                  onChange={(angle) => setAngle(2, angle)}
                  onCommit={(angle) => commitAngle(2, angle)}
                  disabled={autoActive}
                />
              </div>

              <div className="mt-4 space-y-4 border-t border-cream/[0.07] pt-4">
                <div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-cream/70">
                      Kamera naik/turun
                      <span className="ml-1 font-mono text-[10px] text-cream/35">
                        CH0
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-gold">
                      {angles[0]}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={1}
                    value={angles[0]}
                    disabled={autoActive}
                    onChange={(e) => setAngle(0, Number(e.target.value))}
                    onPointerUp={(e) =>
                      commitAngle(0, Number(e.currentTarget.value))
                    }
                    onKeyUp={(e) => commitAngle(0, Number(e.currentTarget.value))}
                    style={rangeStyle(angles[0])}
                    className="mt-2 w-full cursor-pointer disabled:opacity-40"
                    aria-label="Sudut kamera naik/turun"
                  />
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={autoActive}
                      onClick={() => stepCamera("up")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-cream/10 bg-olive-800/80 px-2 py-2 text-xs font-semibold text-cream transition-colors hover:border-gold/40 hover:bg-olive-700 disabled:opacity-40"
                    >
                      <ArrowUp className="size-3.5 text-gold" aria-hidden="true" />
                      Naik
                    </button>
                    <button
                      type="button"
                      disabled={autoActive}
                      onClick={() => stepCamera("down")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-cream/10 bg-olive-800/80 px-2 py-2 text-xs font-semibold text-cream transition-colors hover:border-gold/40 hover:bg-olive-700 disabled:opacity-40"
                    >
                      <ArrowDown
                        className="size-3.5 text-gold"
                        aria-hidden="true"
                      />
                      Turun
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-cream/70">
                      Kamera kiri/kanan
                      <span className="ml-1 font-mono text-[10px] text-cream/35">
                        CH1
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-gold">
                      {angles[1]}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={1}
                    value={angles[1]}
                    disabled={autoActive}
                    onChange={(e) => setAngle(1, Number(e.target.value))}
                    onPointerUp={(e) =>
                      commitAngle(1, Number(e.currentTarget.value))
                    }
                    onKeyUp={(e) => commitAngle(1, Number(e.currentTarget.value))}
                    style={rangeStyle(angles[1])}
                    className="mt-2 w-full cursor-pointer disabled:opacity-40"
                    aria-label="Sudut kamera kiri/kanan"
                  />
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={autoActive}
                      onClick={() => stepCamera("left")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-cream/10 bg-olive-800/80 px-2 py-2 text-xs font-semibold text-cream transition-colors hover:border-gold/40 hover:bg-olive-700 disabled:opacity-40"
                    >
                      <ArrowLeft
                        className="size-3.5 text-gold"
                        aria-hidden="true"
                      />
                      Kiri
                    </button>
                    <button
                      type="button"
                      disabled={autoActive}
                      onClick={() => stepCamera("right")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-cream/10 bg-olive-800/80 px-2 py-2 text-xs font-semibold text-cream transition-colors hover:border-gold/40 hover:bg-olive-700 disabled:opacity-40"
                    >
                      <ArrowRight
                        className="size-3.5 text-gold"
                        aria-hidden="true"
                      />
                      Kanan
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mode, mapping, dan daya */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-cream/10 bg-olive-900/50 p-5 shadow-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
                  <Bot className="size-5 text-gold" aria-hidden="true" />
                  Mode robot
                </h3>
                <p className="mt-1 text-sm text-cream/60">
                  Otomatis mengikuti mapping dan ultrasonik. Manual memberi
                  kendali penuh dari tuas.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  autoActive
                    ? "border-gold/40 bg-gold/10 text-gold-light"
                    : "border-olive-300/30 bg-olive-500/15 text-olive-200"
                }`}
              >
                {autoActive ? (
                  <Bot className="size-3.5" aria-hidden="true" />
                ) : (
                  <Hand className="size-3.5" aria-hidden="true" />
                )}
                {autoActive ? "Otomatis" : "Manual"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => changeMode("manual")}
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-colors ${
                  !autoActive
                    ? "border-olive-300/40 bg-olive-500/20 text-olive-100"
                    : "border-cream/10 bg-ink/40 text-cream/60 hover:border-cream/25 hover:text-cream"
                }`}
              >
                <Hand className="size-4" aria-hidden="true" />
                Manual
              </button>
              <button
                type="button"
                onClick={() => changeMode("auto")}
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-colors ${
                  autoActive
                    ? "border-gold/50 bg-gold/15 text-gold-light"
                    : "border-cream/10 bg-ink/40 text-cream/60 hover:border-cream/25 hover:text-cream"
                }`}
              >
                <Bot className="size-4" aria-hidden="true" />
                Otomatis
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-cream/50">
              {autoActive
                ? `Robot berjalan sendiri${telemetry?.autoState ? ` · fase ${telemetry.autoState}` : ""}. Ultrasonik depan mencegah tabrakan; ultrasonik belakang menghentikan mundur dan menurunkan probe saat pot terdeteksi.`
                : "Mode manual aktif. Tuas website mengendalikan motor; fitur otomatis dilepas sampai Anda memilih Otomatis lagi."}
            </p>
            {autoActive && (
              <button
                type="button"
                onClick={() => changeMode("manual")}
                className="mt-4 flex items-center gap-2 rounded-full bg-alert px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-alert/90"
              >
                <Square className="size-4" aria-hidden="true" />
                Hentikan otomatis
              </button>
            )}
          </section>

          <section className="rounded-3xl border border-cream/10 bg-olive-900/50 p-5 shadow-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
                  <MapIcon className="size-5 text-gold" aria-hidden="true" />
                  File mapping
                </h3>
                <p className="mt-1 text-sm text-cream/60">
                  Satu file JSON aktif untuk jalur otomatis.
                </p>
              </div>
              <span className="rounded-full border border-cream/10 bg-ink/50 px-2.5 py-1 font-mono text-[10px] font-semibold text-cream/50">
                ≤32 KB
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-cream/10 bg-ink/40 p-3">
              {mapping ? (
                <div className="flex items-start gap-3">
                  <FileJson
                    className="mt-0.5 size-5 shrink-0 text-gold"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-semibold text-cream">
                      {mapping.meta.filename}
                    </p>
                    <p className="mt-0.5 text-xs text-cream/55">
                      {mapping.meta.name ? `${mapping.meta.name} · ` : ""}
                      {mapping.meta.steps} langkah ·{" "}
                      {mapping.meta.loop ? "loop" : "sekali jalan"}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-cream/55">
                  Belum ada mapping. Mode otomatis tetap aman memakai patroli
                  ultrasonik.
                </p>
              )}
            </div>

            <input
              ref={mappingInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void onPickMapping(e.target.files?.[0])}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mappingBusy}
                onClick={() => mappingInput.current?.click()}
                className="flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-gold-light disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="size-4" aria-hidden="true" />
                {mappingBusy
                  ? "Mengunggah…"
                  : mapping
                    ? "Ganti file"
                    : "Unggah file"}
              </button>
              {mapping && (
                <button
                  type="button"
                  disabled={mappingBusy}
                  onClick={() => void onDeleteMapping()}
                  className="flex items-center gap-2 rounded-full border border-alert/40 px-4 py-2 text-sm font-semibold text-red-200 transition-colors hover:bg-alert/10 disabled:opacity-50"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Hapus
                </button>
              )}
              <a
                href="/mapping-contoh.json"
                download
                className="flex items-center gap-2 rounded-full border border-cream/15 px-4 py-2 text-sm font-semibold text-cream/70 transition-colors hover:border-cream/30 hover:text-cream"
              >
                <FileJson className="size-4" aria-hidden="true" />
                Contoh
              </a>
            </div>
            {mappingMsg && (
              <p className="mt-3 text-xs leading-relaxed text-cream/60">
                {mappingMsg}
              </p>
            )}
          </section>

          <section className="rounded-3xl border border-cream/10 bg-olive-900/50 p-5 shadow-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
                  <Power className="size-5 text-gold" aria-hidden="true" />
                  Daya robot
                </h3>
                <p className="mt-1 text-sm text-cream/60">
                  Relay di ESP32-CAM menyalakan controller dan L298N.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  !camOnline
                    ? "border-cream/10 bg-cream/[0.04] text-cream/50"
                    : powerWait !== null
                      ? "border-gold/40 bg-gold/10 text-gold-light"
                      : robotOn
                        ? "border-olive-300/30 bg-olive-500/15 text-olive-200"
                        : "border-cream/10 bg-cream/[0.04] text-cream/60"
                }`}
              >
                {!camOnline
                  ? "CAM offline"
                  : powerWait !== null
                    ? "Memproses…"
                    : robotOn
                      ? camPower?.motorPower === false
                        ? "L298N menyusul"
                        : "Menyala"
                      : "Mati"}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!camOnline}
                onClick={() => {
                  dispatch({ type: "power", on: true });
                  setPowerWait(true);
                }}
                className="flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-gold-light disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Power className="size-4" aria-hidden="true" />
                Nyalakan
              </button>
              <button
                type="button"
                disabled={!camOnline}
                onClick={() => {
                  dispatch({ type: "move", dir: "stop" }, false);
                  dispatch({ type: "power", on: false });
                  setPowerWait(false);
                }}
                className="flex items-center gap-2 rounded-full border border-cream/15 px-4 py-2 text-sm font-semibold text-cream/70 transition-colors hover:border-cream/30 hover:text-cream disabled:cursor-not-allowed disabled:opacity-40"
              >
                <PowerOff className="size-4" aria-hidden="true" />
                Matikan
              </button>
            </div>
            {!camOnline && (
              <p className="mt-3 text-xs text-cream/50">
                Relay terpasang di ESP32-CAM, jadi tombol aktif setelah CAM
                online.
              </p>
            )}
            {camOnline && !robotOn && (
              <p className="mt-3 text-xs text-cream/50">
                Saat robot mati, controller tidak merespons tuas dan data
                sensor. Nyalakan dulu, tunggu beberapa detik.
              </p>
            )}
          </section>
        </div>

        <section className="mt-6 rounded-3xl border border-cream/10 bg-olive-900/50 p-5 shadow-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
                <Radar className="size-5 text-gold" aria-hidden="true" />
                Radar jarak depan &amp; belakang
              </h3>
              <p className="mt-1 text-sm text-cream/60">
                Skala 0–150 cm. Makin dekat objek, robot makin cepat berhenti.
                Depan mencegah tabrakan; belakang menghentikan mundur dan
                menurunkan probe saat pot terdeteksi.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                telemetry
                  ? "border-olive-300/30 bg-olive-500/15 text-olive-200"
                  : "border-cream/10 bg-cream/[0.04] text-cream/50"
              }`}
            >
              <Activity
                className={`size-3.5 ${telemetry ? "" : "opacity-40"}`}
                aria-hidden="true"
              />
              {telemetry ? "Live" : "Menunggu"}
            </span>
          </div>

          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-cream/[0.06] bg-ink/35 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-cream/45">
                Sensor depan
              </p>
              <ProximityMeter
                distance={telemetry?.distance}
                valid={telemetry?.distanceValid}
                threshold={OBSTACLE_CM}
                side="depan"
              />
            </div>
            <div className="rounded-2xl border border-cream/[0.06] bg-ink/35 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-cream/45">
                Sensor belakang
              </p>
              <ProximityMeter
                distance={telemetry?.rearDistance}
                valid={telemetry?.rearDistanceValid}
                threshold={OBSTACLE_CM}
                side="belakang"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[10px] font-semibold uppercase tracking-[0.08em]">
            <div className="rounded-xl border border-alert/25 bg-alert/[0.07] px-2 py-2 text-red-300">
              0–{OBSTACLE_CM} cm
              <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-cream/45">
                Berhenti
              </span>
            </div>
            <div className="rounded-xl border border-gold/25 bg-gold/[0.07] px-2 py-2 text-gold-light">
              {OBSTACLE_CM + 1}–50 cm
              <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-cream/45">
                Pelan
              </span>
            </div>
            <div className="rounded-xl border border-olive-300/25 bg-olive-500/[0.08] px-2 py-2 text-olive-200">
              51–150 cm
              <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-cream/45">
                Jalan
              </span>
            </div>
          </div>

          {(telemetry?.obstacle || telemetry?.rearObstacle) && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-alert/30 bg-alert/10 px-3 py-2.5 text-sm font-semibold text-red-200"
            >
              <ShieldAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              {telemetry?.obstacle
                ? `Objek di depan lebih dekat dari ${OBSTACLE_CM} cm. Jangan maju sebelum jalur aman.`
                : `Objek di belakang lebih dekat dari ${OBSTACLE_CM} cm. Robot berhenti mundur dan probe diturunkan bila pot terdeteksi.`}
            </p>
          )}
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-cream/10 bg-olive-900/50 p-5 shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-cream">
                <ScanEye className="size-5 text-gold" aria-hidden="true" />
                Vision AI (Roboflow)
              </h3>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  aiArmed
                    ? "border-olive-300/30 bg-olive-500/15 text-olive-200"
                    : "border-cream/10 bg-cream/[0.04] text-cream/50"
                }`}
              >
                {aiArmed ? "Memantau" : "Nonaktif"}
              </span>
            </div>
            <p className="mt-2 text-sm text-cream/60">
              Roboflow hanya mendeteksi objek. Prediksi penyakit tetap dari
              model ML KIRA. Foto disimpan saat objek terdeteksi, atau lewat
              tombol Capture.
            </p>
            <label
              htmlFor="ai-target"
              className="mt-4 block text-sm font-medium text-cream/75"
            >
              Objek target (deteksi)
            </label>
            <input
              id="ai-target"
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="* (semua objek) atau leaf"
              className="mt-1.5 w-full rounded-xl border border-cream/10 bg-ink/60 px-3 py-2 text-sm text-cream outline-none transition-colors placeholder:text-cream/30 focus:border-gold/60"
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "ai", armed: true, target });
                  setAiArmed(true);
                }}
                className="flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-gold-light"
              >
                <ScanEye className="size-4" aria-hidden="true" />
                Mulai pantau
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "ai", armed: false, target });
                  setAiArmed(false);
                }}
                className="flex items-center gap-2 rounded-full border border-cream/15 px-4 py-2 text-sm font-semibold text-cream/70 transition-colors hover:border-cream/30 hover:text-cream"
              >
                <Square className="size-4" aria-hidden="true" />
                Hentikan
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: "capture" })}
                className="flex items-center gap-2 rounded-full border border-gold/40 px-4 py-2 text-sm font-semibold text-gold-light transition-colors hover:bg-gold/10"
              >
                <Camera className="size-4" aria-hidden="true" />
                Foto + AI sekarang
              </button>
            </div>
          </section>

          <section className="rounded-3xl border border-cream/10 bg-olive-900/50 p-5 shadow-panel">
            <h3 className="font-display text-lg font-bold text-cream">
              Perintah terakhir
            </h3>
            {log.length === 0 ? (
              <p className="mt-2 text-sm text-cream/60">
                Belum ada perintah. Gerakkan tuas atau tekan tombol di atas.
              </p>
            ) : (
              <ol className="mt-3 divide-y divide-cream/[0.07] text-sm">
                {log.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-4 py-2"
                  >
                    <span className="flex items-center gap-2 text-cream/80">
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-gold"
                        aria-hidden="true"
                      />
                      {entry.text}
                    </span>
                    <span className="font-mono text-xs text-cream/50">
                      {entry.time}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
