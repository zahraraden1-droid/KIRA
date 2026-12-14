"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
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
import RobotLock from "@/components/RobotLock";
import CommandNotice from "@/components/CommandNotice";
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
  const {
    status,
    send,
    telemetry,
    controllerOnline,
    deviceOnline,
    notice,
    clearNotice,
  } = useRobot();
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
  const servoDragging = useRef(false);
  const servoPending = useRef<{
    index: 0 | 1 | 2;
    angle: number;
    at: number;
  } | null>(null);
  const [servoWarn, setServoWarn] = useState(false);
  const lastMoveDir = useRef<MoveDir | null>(null);
  const lastMoveLogAt = useRef(0);
  const connected = status === "connected";
  const autoActive = mode === "auto";
  // ESP32 Dev mengendalikan motor, servo, probe, dan mode. Saat hanya CAM yang
  // online, halaman tetap terbuka untuk menyalakan relay, tetapi kontrol Dev
  // dinonaktifkan sampai controllerOnline menjadi true.
  const devOnline = controllerOnline !== false;
  const controlsDisabled = autoActive || !devOnline;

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

  // Sinkronkan sudut servo dari telemetry, kecuali saat user sedang
  // menggeser slider (supaya thumb tidak "ditarik" balik ke nilai lama).
  useEffect(() => {
    if (!telemetry) return;

    // Perintah servo dianggap gagal kalau robot tidak melaporkan sudut baru
    // dalam beberapa detik (mis. ESP32 putus/reset atau servo tanpa daya).
    const pending = servoPending.current;
    if (pending) {
      const actual = [telemetry.ch0, telemetry.ch1, telemetry.ch2][
        pending.index
      ];
      if (Math.abs(actual - pending.angle) <= 2) {
        servoPending.current = null;
        setServoWarn(false);
      } else if (Date.now() - pending.at > 4000) {
        setServoWarn(true);
      }
    }

    if (servoDragging.current) return;
    // Tunggu lebih lama bila ada perintah servo yang belum dikonfirmasi,
    // supaya slider tidak langsung "mental" balik sebelum robot sempat lapor.
    const holdMs = servoPending.current ? 4000 : 1500;
    if (Date.now() - servoAt.current < holdMs) return;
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

  // Mulai interaksi: tahan sinkronisasi telemetry selama slider digeser.
  const beginServoDrag = useCallback(() => {
    servoAt.current = Date.now();
    servoDragging.current = true;
    servoPending.current = null;
    setServoWarn(false);
  }, []);

  const commitAngle = useCallback(
    (index: 0 | 1 | 2, value: number) => {
      servoAt.current = Date.now();
      servoDragging.current = false;
      const next = clampAngle(value);
      servoPending.current = { index, angle: next, at: Date.now() };
      setServoWarn(false);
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

  // Halaman controller boleh dibuka saat CAM online (deviceOnline). Kontrol
  // gerak/servo tetap menunggu ESP32 Dev; tombol relay harus bisa dipakai agar
  // suplai Dev menyala lebih dulu.
  if (!connected || deviceOnline === false) {
    return (
      <>
        {notice && <CommandNotice message={notice} onClose={clearNotice} />}
        <RobotLock
          feature="controller"
          description={
            connected
              ? "Belum ada perangkat yang terhubung. Nyalakan ESP32-CAM (relay daya) agar halaman ini bisa dipakai menyalakan robot, lalu hubungkan ulang."
              : "Tuas gerak, servo, dan kontrol kamera hanya aktif setelah robot terhubung. Controller tetap terkunci agar tidak ada perintah yang dikirim dari sesi yang belum aman."
          }
        />
      </>
    );
  }

  return (
    <div className="relative overflow-hidden">
      {notice && <CommandNotice message={notice} onClose={clearNotice} />}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-0 size-[420px] rounded-full bg-teal-500/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-40 size-[380px] rounded-full bg-aqua/10 blur-[130px]"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-8 sm:pt-10">
        <header>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-aqua">
              Kontrol langsung
            </p>
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                robotOn
                  ? "border-olive/35 bg-olive/15 text-earth"
                  : "border-alert/30 bg-alert/10 text-danger-text"
              }`}
            >
              <Activity className="size-3.5" aria-hidden="true" />
              {robotOn ? "Siap dikendalikan" : "Daya motor OFF"}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-mist/10 bg-mist/[0.04] px-2.5 py-1 text-[11px] font-semibold text-mist/55">
              <Smartphone className="size-3.5 text-aqua" aria-hidden="true" />
              Kokpit landscape
            </span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold text-mist sm:text-4xl">
            <span className="text-gradient-accent">Controller</span> robot
          </h1>
          <p className="mt-2 max-w-2xl text-mist/55">
            Geser tuas ke arah maju atau mundur. Tuas mengunci di posisi
            terakhir, jadi motor terus berjalan sampai tombol Berhenti ditekan.
            Di laptop bisa pakai panah/WASD, Escape untuk berhenti.
          </p>
        </header>

        {!devOnline && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-aqua/25 bg-aqua/[0.08] px-4 py-3 text-xs leading-relaxed text-aqua-light">
            <Bot className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <strong className="font-semibold">
                ESP32 Dev (controller) belum menyala.
              </strong>{" "}
              {camOnline
                ? "Tekan Nyalakan pada kartu daya robot agar relay memberi suplai ke ESP32 Dev. Tuas, servo, probe, dan mode aktif otomatis setelah Dev terhubung."
                : "Pastikan ESP32-CAM online, lalu nyalakan relay daya dari halaman ini agar ESP32 Dev ikut hidup."}
            </p>
          </div>
        )}

        {devOnline && !robotOn && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-alert/25 bg-alert/[0.08] px-4 py-3 text-xs leading-relaxed text-danger-text">
            <ShieldAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p>
              <strong className="font-semibold">
                Robot terhubung, tetapi daya motor masih OFF.
              </strong>{" "}
              {camOnline
                ? "Tekan Nyalakan pada kartu daya agar relay L298N menyala."
                : "Nyalakan robot dan pastikan ESP32-CAM online; relay daya dikendalikan kamera."}{" "}
              Tuas hanya mengubah PWM — roda tidak bergerak tanpa suplai motor.
            </p>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-aqua/20 bg-aqua/[0.07] px-4 py-3 text-xs leading-relaxed text-aqua-light sm:hidden">
          <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Putar HP ke mode <strong>landscape</strong> agar tuas motor dan
            panel servo tanah tampil berdampingan seperti kokpit.
          </p>
        </div>

        <section className="relative mt-6 overflow-hidden rounded-[2rem] border border-earth/15 bg-gradient-to-br from-teal-900/90 via-navy/75 to-burgundy/25 shadow-[0_30px_90px_-50px_var(--shadow-drop)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-earth/45 to-transparent"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mist/[0.07] px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-mist">
                <Bot className="size-5 text-aqua" aria-hidden="true" />
                Kokpit kendali
              </h2>
              <p className="mt-0.5 text-sm text-mist/50">
                Motor di kiri, servo tanah di kanan, visual robot di tengah.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  autoActive
                    ? "border-aqua/40 bg-aqua/10 text-aqua-light"
                    : "border-teal-300/30 bg-teal-500/15 text-teal-200"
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
                    ? "border-teal-300/30 bg-teal-500/15 text-teal-200"
                    : "border-alert/30 bg-alert/10 text-danger-text"
                }`}
              >
                <Power className="size-3.5" aria-hidden="true" />
                {robotOn ? "Daya ON" : "Daya OFF"}
              </span>
            </div>
          </div>

          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.2fr)_minmax(0,0.92fr)]">
            {/* Tuas motor */}
            <div className="order-1 flex flex-col rounded-2xl border border-mist/[0.07] bg-navy/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-mist">
                  Gerak motor
                </h3>
                <span className="hidden rounded-full border border-mist/10 bg-navy/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-mist/45 lg:inline-block">
                  L298N · 2 motor
                </span>
              </div>
              <div className="mt-3 flex flex-1 flex-col items-center justify-center">
                <AnalogStick onMove={onMove} disabled={controlsDisabled} />
              </div>
            </div>

            {/* Visual robot */}
            <div className="order-3 rounded-2xl border border-mist/[0.07] bg-navy/35 p-4 sm:col-span-2 md:order-2 md:col-span-1">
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
            <div className="order-2 flex flex-col rounded-2xl border border-mist/[0.07] bg-navy/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-mist">
                  Servo &amp; probe
                </h3>
                <span className="hidden rounded-full border border-mist/10 bg-navy/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-mist/45 lg:inline-block">
                  PWM GPIO
                </span>
              </div>

              <div className="mt-4">
                <ProbeControl
                  value={angles[2]}
                  onChange={(angle) => setAngle(2, angle)}
                  onCommit={(angle) => commitAngle(2, angle)}
                  onDragStart={beginServoDrag}
                  disabled={controlsDisabled}
                />
              </div>

              <div className="mt-4 space-y-4 border-t border-mist/[0.07] pt-4">
                <div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-mist/70">
                      Kamera naik/turun
                      <span className="ml-1 font-mono text-[10px] text-mist/35">
                        Servo 0
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-aqua">
                      {angles[0]}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={1}
                    value={angles[0]}
                    disabled={controlsDisabled}
                    onChange={(e) => setAngle(0, Number(e.target.value))}
                    onPointerDown={beginServoDrag}
                    onPointerUp={(e) =>
                      commitAngle(0, Number(e.currentTarget.value))
                    }
                    onPointerCancel={() => {
                      servoDragging.current = false;
                    }}
                    onKeyUp={(e) => commitAngle(0, Number(e.currentTarget.value))}
                    style={rangeStyle(angles[0])}
                    className="mt-2 w-full cursor-pointer disabled:opacity-40"
                    aria-label="Sudut kamera naik/turun"
                  />
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => stepCamera("up")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-mist/10 bg-teal-800/80 px-2 py-2 text-xs font-semibold text-mist transition-colors hover:border-aqua/40 hover:bg-teal-700 disabled:opacity-40"
                    >
                      <ArrowUp className="size-3.5 text-aqua" aria-hidden="true" />
                      Naik
                    </button>
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => stepCamera("down")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-mist/10 bg-teal-800/80 px-2 py-2 text-xs font-semibold text-mist transition-colors hover:border-aqua/40 hover:bg-teal-700 disabled:opacity-40"
                    >
                      <ArrowDown
                        className="size-3.5 text-aqua"
                        aria-hidden="true"
                      />
                      Turun
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="whitespace-nowrap font-medium text-mist/70">
                      Kamera kiri/kanan
                      <span className="ml-1 font-mono text-[10px] text-mist/35">
                        Servo 1
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-aqua">
                      {angles[1]}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    step={1}
                    value={angles[1]}
                    disabled={controlsDisabled}
                    onChange={(e) => setAngle(1, Number(e.target.value))}
                    onPointerDown={beginServoDrag}
                    onPointerUp={(e) =>
                      commitAngle(1, Number(e.currentTarget.value))
                    }
                    onPointerCancel={() => {
                      servoDragging.current = false;
                    }}
                    onKeyUp={(e) => commitAngle(1, Number(e.currentTarget.value))}
                    style={rangeStyle(angles[1])}
                    className="mt-2 w-full cursor-pointer disabled:opacity-40"
                    aria-label="Sudut kamera kiri/kanan"
                  />
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => stepCamera("left")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-mist/10 bg-teal-800/80 px-2 py-2 text-xs font-semibold text-mist transition-colors hover:border-aqua/40 hover:bg-teal-700 disabled:opacity-40"
                    >
                      <ArrowLeft
                        className="size-3.5 text-aqua"
                        aria-hidden="true"
                      />
                      Kiri
                    </button>
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => stepCamera("right")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-mist/10 bg-teal-800/80 px-2 py-2 text-xs font-semibold text-mist transition-colors hover:border-aqua/40 hover:bg-teal-700 disabled:opacity-40"
                    >
                      <ArrowRight
                        className="size-3.5 text-aqua"
                        aria-hidden="true"
                      />
                      Kanan
                    </button>
                  </div>
                </div>
              </div>

              {servoWarn && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-alert/25 bg-alert/[0.08] px-3 py-2 text-[11px] leading-relaxed text-danger-text">
                  <ShieldAlert
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <p>
                    Robot belum mengonfirmasi sudut servo baru, jadi slider
                    kembali ke sudut terakhir yang dilaporkan. Periksa koneksi
                    ESP32 Dev dan suplai 5V servo (harus terpisah dari ESP32).
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Mode, mapping, dan daya */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/80 via-navy/70 to-navy/85 p-5 shadow-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-mist">
                  <Bot className="size-5 text-aqua" aria-hidden="true" />
                  Mode robot
                </h3>
                <p className="mt-1 text-sm text-mist/60">
                  Otomatis mengikuti mapping dan ultrasonik. Manual memberi
                  kendali penuh dari tuas.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  autoActive
                    ? "border-aqua/40 bg-aqua/10 text-aqua-light"
                    : "border-teal-300/30 bg-teal-500/15 text-teal-200"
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
                disabled={!devOnline}
                onClick={() => changeMode("manual")}
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  !autoActive
                    ? "border-teal-300/40 bg-teal-500/20 text-teal-100"
                    : "border-mist/10 bg-navy/40 text-mist/60 hover:border-mist/25 hover:text-mist"
                }`}
              >
                <Hand className="size-4" aria-hidden="true" />
                Manual
              </button>
              <button
                type="button"
                disabled={!devOnline}
                onClick={() => changeMode("auto")}
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  autoActive
                    ? "border-aqua/50 bg-aqua/15 text-aqua-light"
                    : "border-mist/10 bg-navy/40 text-mist/60 hover:border-mist/25 hover:text-mist"
                }`}
              >
                <Bot className="size-4" aria-hidden="true" />
                Otomatis
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-mist/50">
              {autoActive
                ? `Robot berjalan sendiri${telemetry?.autoState ? ` · fase ${telemetry.autoState}` : ""}. Ultrasonik depan mencegah tabrakan; ultrasonik belakang menghentikan mundur dan menurunkan probe saat pot terdeteksi.`
                : "Mode manual aktif. Tuas website mengendalikan motor; fitur otomatis dilepas sampai Anda memilih Otomatis lagi."}
            </p>
            {autoActive && (
              <button
                type="button"
                onClick={() => changeMode("manual")}
                className="mt-4 flex items-center gap-2 rounded-full bg-alert px-4 py-2 text-sm font-bold text-navy transition-colors hover:bg-alert/90"
              >
                <Square className="size-4" aria-hidden="true" />
                Hentikan otomatis
              </button>
            )}
          </section>

          <section className="rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/80 via-navy/70 to-navy/85 p-5 shadow-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-mist">
                  <MapIcon className="size-5 text-aqua" aria-hidden="true" />
                  File mapping
                </h3>
                <p className="mt-1 text-sm text-mist/60">
                  Satu file JSON aktif untuk jalur otomatis.
                </p>
              </div>
              <span className="rounded-full border border-mist/10 bg-navy/50 px-2.5 py-1 font-mono text-[10px] font-semibold text-mist/50">
                ≤32 KB
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-mist/10 bg-navy/40 p-3">
              {mapping ? (
                <div className="flex items-start gap-3">
                  <FileJson
                    className="mt-0.5 size-5 shrink-0 text-aqua"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-semibold text-mist">
                      {mapping.meta.filename}
                    </p>
                    <p className="mt-0.5 text-xs text-mist/55">
                      {mapping.meta.name ? `${mapping.meta.name} · ` : ""}
                      {mapping.meta.steps} langkah ·{" "}
                      {mapping.meta.loop ? "loop" : "sekali jalan"}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-mist/55">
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
                disabled={mappingBusy || !devOnline}
                onClick={() => mappingInput.current?.click()}
                className="flex items-center gap-2 rounded-full bg-aqua px-4 py-2 text-sm font-bold text-navy transition-colors hover:bg-aqua-light disabled:cursor-not-allowed disabled:opacity-50"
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
                  disabled={mappingBusy || !devOnline}
                  onClick={() => void onDeleteMapping()}
                  className="flex items-center gap-2 rounded-full border border-alert/40 px-4 py-2 text-sm font-semibold text-danger-text transition-colors hover:bg-alert/10 disabled:opacity-50"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Hapus
                </button>
              )}
              <a
                href="/mapping-contoh.json"
                download
                className="flex items-center gap-2 rounded-full border border-mist/15 px-4 py-2 text-sm font-semibold text-mist/70 transition-colors hover:border-mist/30 hover:text-mist"
              >
                <FileJson className="size-4" aria-hidden="true" />
                Contoh
              </a>
            </div>
            {mappingMsg && (
              <p className="mt-3 text-xs leading-relaxed text-mist/60">
                {mappingMsg}
              </p>
            )}
          </section>

          <section className="rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/80 via-navy/70 to-navy/85 p-5 shadow-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-mist">
                  <Power className="size-5 text-aqua" aria-hidden="true" />
                  Daya robot
                </h3>
                <p className="mt-1 text-sm text-mist/60">
                  Relay di ESP32-CAM menyalakan controller dan L298N.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  !camOnline
                    ? "border-mist/10 bg-mist/[0.04] text-mist/50"
                    : powerWait !== null
                      ? "border-aqua/40 bg-aqua/10 text-aqua-light"
                      : robotOn
                        ? "border-teal-300/30 bg-teal-500/15 text-teal-200"
                        : "border-mist/10 bg-mist/[0.04] text-mist/60"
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
                className="flex items-center gap-2 rounded-full bg-aqua px-4 py-2 text-sm font-bold text-navy transition-colors hover:bg-aqua-light disabled:cursor-not-allowed disabled:opacity-40"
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
                className="flex items-center gap-2 rounded-full border border-mist/15 px-4 py-2 text-sm font-semibold text-mist/70 transition-colors hover:border-mist/30 hover:text-mist disabled:cursor-not-allowed disabled:opacity-40"
              >
                <PowerOff className="size-4" aria-hidden="true" />
                Matikan
              </button>
            </div>
            {!camOnline && (
              <p className="mt-3 text-xs text-mist/50">
                Relay terpasang di ESP32-CAM, jadi tombol aktif setelah CAM
                online.
              </p>
            )}
            {camOnline && !robotOn && (
              <p className="mt-3 text-xs text-mist/50">
                Saat robot mati, controller tidak merespons tuas dan data
                sensor. Nyalakan dulu, tunggu beberapa detik.
              </p>
            )}
          </section>
        </div>

        <section className="mt-6 rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/80 via-navy/70 to-navy/85 p-5 shadow-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-mist">
                <Radar className="size-5 text-aqua" aria-hidden="true" />
                Radar jarak depan &amp; belakang
              </h3>
              <p className="mt-1 text-sm text-mist/60">
                Skala 0–150 cm. Makin dekat objek, robot makin cepat berhenti.
                Depan mencegah tabrakan; belakang menghentikan mundur dan
                menurunkan probe saat pot terdeteksi.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                telemetry
                  ? "border-teal-300/30 bg-teal-500/15 text-teal-200"
                  : "border-mist/10 bg-mist/[0.04] text-mist/50"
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
            <div className="rounded-2xl border border-mist/[0.06] bg-navy/35 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-mist/45">
                Sensor depan
              </p>
              <ProximityMeter
                distance={telemetry?.distance}
                valid={telemetry?.distanceValid}
                threshold={OBSTACLE_CM}
                side="depan"
              />
            </div>
            <div className="rounded-2xl border border-mist/[0.06] bg-navy/35 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-mist/45">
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
            <div className="rounded-xl border border-alert/25 bg-alert/[0.07] px-2 py-2 text-danger-text">
              0–{OBSTACLE_CM} cm
              <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-mist/45">
                Berhenti
              </span>
            </div>
            <div className="rounded-xl border border-aqua/25 bg-aqua/[0.07] px-2 py-2 text-aqua-light">
              {OBSTACLE_CM + 1}–50 cm
              <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-mist/45">
                Pelan
              </span>
            </div>
            <div className="rounded-xl border border-teal-300/25 bg-teal-500/[0.08] px-2 py-2 text-teal-200">
              51–150 cm
              <span className="mt-0.5 block text-[9px] font-medium normal-case tracking-normal text-mist/45">
                Jalan
              </span>
            </div>
          </div>

          {(telemetry?.obstacle || telemetry?.rearObstacle) && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-alert/30 bg-alert/10 px-3 py-2.5 text-sm font-semibold text-danger-text"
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
          <section className="rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/80 via-navy/70 to-navy/85 p-5 shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-mist">
                <ScanEye className="size-5 text-aqua" aria-hidden="true" />
                Vision AI (Roboflow)
              </h3>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  aiArmed
                    ? "border-teal-300/30 bg-teal-500/15 text-teal-200"
                    : "border-mist/10 bg-mist/[0.04] text-mist/50"
                }`}
              >
                {aiArmed ? "Memantau" : "Nonaktif"}
              </span>
            </div>
            <p className="mt-2 text-sm text-mist/60">
              Roboflow hanya mendeteksi objek. Prediksi penyakit tetap dari
              model ML KIRA. Foto disimpan saat objek terdeteksi, atau lewat
              tombol Capture.
            </p>
            <label
              htmlFor="ai-target"
              className="mt-4 block text-sm font-medium text-mist/75"
            >
              Objek target (deteksi)
            </label>
            <input
              id="ai-target"
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="* (semua objek) atau leaf"
              className="mt-1.5 w-full rounded-xl border border-mist/10 bg-navy/60 px-3 py-2 text-sm text-mist outline-none transition-colors placeholder:text-mist/30 focus:border-aqua/60"
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "ai", armed: true, target });
                  setAiArmed(true);
                }}
                className="flex items-center gap-2 rounded-full bg-aqua px-4 py-2 text-sm font-bold text-navy transition-colors hover:bg-aqua-light"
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
                className="flex items-center gap-2 rounded-full border border-mist/15 px-4 py-2 text-sm font-semibold text-mist/70 transition-colors hover:border-mist/30 hover:text-mist"
              >
                <Square className="size-4" aria-hidden="true" />
                Hentikan
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: "capture" })}
                className="flex items-center gap-2 rounded-full border border-aqua/40 px-4 py-2 text-sm font-semibold text-aqua-light transition-colors hover:bg-aqua/10"
              >
                <Camera className="size-4" aria-hidden="true" />
                Foto + AI sekarang
              </button>
            </div>
          </section>

          <section className="rounded-3xl border border-earth/10 bg-gradient-to-b from-teal-900/80 via-navy/70 to-navy/85 p-5 shadow-panel">
            <h3 className="font-display text-lg font-bold text-mist">
              Perintah terakhir
            </h3>
            {log.length === 0 ? (
              <p className="mt-2 text-sm text-mist/60">
                Belum ada perintah. Gerakkan tuas atau tekan tombol di atas.
              </p>
            ) : (
              <ol className="mt-3 divide-y divide-mist/[0.07] text-sm">
                {log.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-4 py-2"
                  >
                    <span className="flex items-center gap-2 text-mist/80">
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-aqua"
                        aria-hidden="true"
                      />
                      {entry.text}
                    </span>
                    <span className="font-mono text-xs text-mist/50">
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
