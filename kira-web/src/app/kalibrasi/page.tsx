"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CalendarClock,
  ChevronDown,
  Droplets,
  FileText,
  FlaskConical,
  Loader2,
  Minus,
  Play,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import RobotLock from "@/components/RobotLock";
import { useRobot } from "@/context/RobotContext";
import {
  downloadCalibrationPdf,
  fetchCalibrationSession,
  fetchCalibrationSessions,
  runCalibrationNow,
  type CalibrationSample,
  type CalibrationSession,
} from "@/lib/calibration";

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const dateShortFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
});

const timeFullFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const numFmt = new Intl.NumberFormat("id-ID");

function statusMeta(status: string) {
  switch (status) {
    case "ok":
      return {
        label: "Berhasil",
        className: "border-teal-300/30 bg-teal-500/10 text-teal-200",
      };
    case "offline":
      return {
        label: "Offline",
        className: "border-rose/30 bg-rose/10 text-rose-light",
      };
    case "kosong":
      return {
        label: "Tanpa data",
        className: "border-warn/30 bg-warn/10 text-warn-text",
      };
    default:
      return {
        label: status || "Gagal",
        className: "border-rose/30 bg-rose/10 text-rose-light",
      };
  }
}

function pctTone(pct: number | undefined) {
  if (pct == null) return "text-mist/40";
  if (pct >= 60) return "text-aqua-light";
  if (pct >= 30) return "text-teal-200";
  if (pct >= 10) return "text-warn-text";
  return "text-rose-light";
}

function kondisi(pct: number) {
  if (pct >= 60) return { label: "Basah", className: "text-aqua-light" };
  if (pct >= 30) return { label: "Lembap", className: "text-teal-200" };
  if (pct >= 10) return { label: "Mulai kering", className: "text-warn-text" };
  return { label: "Kering", className: "text-rose-light" };
}

function deltaLabel(delta: number | undefined) {
  if (delta == null) return { text: "Belum ada pembanding", tone: "text-mist/40" };
  if (delta === 0) return { text: "Stabil", tone: "text-mist/60" };
  if (delta < 0) return { text: `Turun ${Math.abs(delta)}%`, tone: "text-warn-text" };
  return { text: `Naik ${delta}%`, tone: "text-teal-200" };
}

export default function KalibrasiPage() {
  const { status } = useRobot();
  const connected = status === "connected";

  const [sessions, setSessions] = useState<CalibrationSession[]>([]);
  const [nextRunAt, setNextRunAt] = useState<string | null>(null);
  const [intervalMinutes, setIntervalMinutes] = useState(30);
  const [windowSeconds, setWindowSeconds] = useState(15);
  const [dryPct, setDryPct] = useState(10);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, CalibrationSession>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const runningRef = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchCalibrationSessions(60);
      setSessions(data.sessions ?? []);
      setNextRunAt(data.nextRunAt);
      setIntervalMinutes(data.intervalMinutes);
      setWindowSeconds(data.windowSeconds);
      setDryPct(data.dryPct ?? 10);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat log kalibrasi.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!connected) return;
    void load();
    const timer = window.setInterval(() => {
      if (!runningRef.current) void load(true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [connected, load]);

  const latest = sessions[0];

  const summary = useMemo(() => {
    const count = sessions.length;
    const ok = sessions.filter((s) => s.status === "ok");
    return { count, ok: ok.length, trend: deltaLabel(latest?.deltaPct) };
  }, [sessions, latest]);

  const toggle = useCallback(
    async (id: string) => {
      if (openId === id) {
        setOpenId(null);
        return;
      }
      setOpenId(id);
      if (details[id]) return;
      setLoadingId(id);
      try {
        const s = await fetchCalibrationSession(id);
        setDetails((prev) => ({ ...prev, [id]: s }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memuat rincian sesi.");
      } finally {
        setLoadingId(null);
      }
    },
    [openId, details]
  );

  const onRun = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setError(null);
    try {
      const s = await runCalibrationNow();
      setDetails((prev) => ({ ...prev, [s.id]: s }));
      setOpenId(s.id);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menjalankan sesi.");
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }, [load]);

  const onDownload = useCallback(async (id: string) => {
    setDownloadingId(id);
    setError(null);
    try {
      await downloadCalibrationPdf(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunduh PDF.");
    } finally {
      setDownloadingId(null);
    }
  }, []);

  if (!connected) {
    return (
      <RobotLock
        feature="log kalibrasi"
        description="Log kalibrasi berisi data sensor tanah yang tersimpan di server. Hubungkan browser ke server KIRA untuk melihat riwayat sesi dan mengunduh laporannya."
      />
    );
  }

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-0 size-[420px] rounded-full bg-teal-500/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-40 size-[380px] rounded-full bg-aqua/10 blur-[130px]"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-10">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-300/20 bg-teal-800/40 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-teal-200">
              <FlaskConical className="size-3.5" aria-hidden="true" />
              Log kalibrasi probe
            </span>
            <h1 className="mt-4 text-balance font-display text-3xl font-bold text-mist sm:text-4xl">
              Kelembapan tanah,{" "}
              <span className="text-gradient-accent">tercatat</span> tiap{" "}
              {intervalMinutes} menit
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist/60">
              Server merekam telemetry sensor tanah secara otomatis selama{" "}
              {windowSeconds} detik pada setiap sesi. Taruh probe di tanah
              basah, lalu biarkan mengering &mdash; jam dan tanggal setiap
              bacaan tersimpan dan bisa diunduh sebagai PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-full border border-mist/15 px-4 py-2.5 text-sm font-semibold text-mist/75 transition-colors hover:border-mist/30 hover:text-mist disabled:opacity-40"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Muat ulang
            </button>
            <button
              type="button"
              onClick={() => void onRun()}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-aqua to-aqua-light px-5 py-2.5 text-sm font-bold text-navy shadow-[0_18px_45px_-22px_rgb(var(--aqua)/0.9)] transition-all hover:-translate-y-0.5 hover:brightness-105 disabled:translate-y-0 disabled:opacity-60"
            >
              {running ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              {running ? "Mengambil sampel..." : "Jalankan sekarang"}
            </button>
          </div>
        </header>

        {error && (
          <div className="mt-5 flex items-start gap-2 rounded-2xl border border-rose/30 bg-rose/10 px-4 py-3 text-sm text-rose-light">
            <Activity className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-mist/[0.08] bg-navy/40 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">
              <CalendarClock className="size-3.5" aria-hidden="true" />
              Sesi berikutnya
            </p>
            <p className="mt-2 text-2xl font-bold text-mist">
              {nextRunAt ? `${timeFmt.format(new Date(nextRunAt))} WIB` : "--"}
            </p>
            <p className="mt-1 text-xs text-mist/50">
              {nextRunAt ? dateFmt.format(new Date(nextRunAt)) : "menunggu jadwal"}
            </p>
          </div>

          <div className="rounded-2xl border border-mist/[0.08] bg-navy/40 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">
              <FileText className="size-3.5" aria-hidden="true" />
              Sesi tercatat
            </p>
            <p className="mt-2 text-2xl font-bold text-mist">{summary.count}</p>
            <p className="mt-1 text-xs text-mist/50">
              {summary.ok} sesi berisi data telemetry
            </p>
          </div>

          <div className="rounded-2xl border border-mist/[0.08] bg-navy/40 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">
              <Droplets className="size-3.5" aria-hidden="true" />
              Bacaan terakhir
            </p>
            <p className={`mt-2 text-2xl font-bold ${pctTone(latest?.avgPct)}`}>
              {latest?.status === "ok" ? `${latest.avgPct}%` : "--"}
            </p>
            <p className="mt-1 text-xs text-mist/50">
              {latest?.status === "ok"
                ? `raw ${numFmt.format(latest.avgRaw)} · ${kondisi(latest.avgPct).label}`
                : latest
                  ? statusMeta(latest.status).label
                  : "belum ada sesi"}
            </p>
          </div>

          <div className="rounded-2xl border border-mist/[0.08] bg-navy/40 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">
              <TrendingDown className="size-3.5" aria-hidden="true" />
              Perubahan
            </p>
            <p
              className={`mt-2 flex items-center gap-1.5 text-2xl font-bold ${summary.trend.tone}`}
            >
              {latest?.deltaPct != null && latest.deltaPct < 0 ? (
                <TrendingDown className="size-5" aria-hidden="true" />
              ) : latest?.deltaPct != null && latest.deltaPct > 0 ? (
                <TrendingUp className="size-5" aria-hidden="true" />
              ) : (
                <Minus className="size-5" aria-hidden="true" />
              )}
              {summary.trend.text}
            </p>
            <p className="mt-1 text-xs text-mist/50">
              {latest?.dry
                ? "Tanah sudah masuk ambang kering"
                : "Dibanding sesi berhasil sebelumnya"}
            </p>
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-mist">
              Riwayat sesi
            </h2>
            <span className="text-xs text-mist/45">
              Zona waktu WIB · otomatis tiap {intervalMinutes} menit
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-mist/10 bg-navy/30 py-14 text-sm text-mist/50">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Memuat log...
            </div>
          ) : sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-mist/15 bg-navy/25 px-6 py-12 text-center">
              <Droplets
                className="mx-auto size-8 text-mist/30"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-mist/70">
                Belum ada sesi kalibrasi
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-mist/45">
                Sesi pertama berjalan otomatis pada jadwal berikutnya. Tekan
                &ldquo;Jalankan sekarang&rdquo; untuk mengambil sampel tanpa
                menunggu.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => {
                const meta = statusMeta(s.status);
                const open = openId === s.id;
                const detail = details[s.id];
                const delta = deltaLabel(s.deltaPct);
                return (
                  <article
                    key={s.id}
                    className={`overflow-hidden rounded-2xl border bg-navy/35 transition-colors ${
                      open ? "border-aqua/30" : "border-mist/[0.08]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void toggle(s.id)}
                      aria-expanded={open}
                      className="flex w-full flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4 text-left transition-colors hover:bg-mist/[0.03]"
                    >
                      <div className="flex min-w-[160px] items-center gap-3">
                        <span
                          className={`flex size-11 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${
                            s.status === "ok"
                              ? "border-aqua/25 bg-aqua/10 text-aqua-light"
                              : "border-mist/10 bg-mist/5 text-mist/40"
                          }`}
                        >
                          {s.status === "ok" ? `${s.avgPct}%` : "--"}
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-mist">
                            Sesi {s.time} WIB
                          </span>
                          <span className="block text-[11px] text-mist/45">
                            {dateShortFmt.format(new Date(s.startedAt))}
                          </span>
                        </span>
                      </div>

                      <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2 text-xs text-mist/60">
                        <span>
                          <span className="block text-[10px] uppercase tracking-[0.12em] text-mist/35">
                            Raw rata-rata
                          </span>
                          {s.status === "ok" ? numFmt.format(s.avgRaw) : "-"}
                        </span>
                        <span>
                          <span className="block text-[10px] uppercase tracking-[0.12em] text-mist/35">
                            Rentang raw
                          </span>
                          {s.status === "ok"
                            ? `${numFmt.format(s.minRaw)} - ${numFmt.format(s.maxRaw)}`
                            : "-"}
                        </span>
                        <span>
                          <span className="block text-[10px] uppercase tracking-[0.12em] text-mist/35">
                            Perubahan
                          </span>
                          <span className={s.deltaPct == null ? "text-mist/40" : delta.tone}>
                            {s.status === "ok" ? delta.text : "-"}
                          </span>
                        </span>
                      </div>

                      <div className="ml-auto flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                        <ChevronDown
                          className={`size-4 text-mist/40 transition-transform ${open ? "rotate-180" : ""}`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {open && (
                      <div className="border-t border-mist/[0.08] bg-navy/25 px-4 py-4">
                        {loadingId === s.id ? (
                          <div className="flex items-center gap-2 py-4 text-xs text-mist/50">
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            Memuat rincian...
                          </div>
                        ) : (
                          <>
                            {(s.reason || detail?.reason) && (
                              <p className="mb-3 rounded-xl border border-warn/20 bg-warn/[0.07] px-3 py-2 text-xs text-warn-text">
                                {detail?.reason || s.reason}
                              </p>
                            )}

                            <div className="mb-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                              <Detail label="Mulai" value={`${timeFullFmt.format(new Date(s.startedAt))} WIB`} />
                              <Detail label="Selesai" value={`${timeFullFmt.format(new Date(s.endedAt))} WIB`} />
                              <Detail label="Device" value={s.deviceId || "-"} />
                              <Detail label="Mode robot" value={s.mode || "-"} />
                              <Detail label="Sudut probe" value={`${s.probeAngle} derajat`} />
                              <Detail label="Jarak ultrasonik" value={`${s.distanceCm} cm`} />
                              <Detail
                                label="Sampel"
                                value={`${detail?.samples?.length ?? 0} bacaan`}
                              />
                              <Detail label="Ambang kering" value={`< ${dryPct}%`} />
                            </div>

                            <div className="overflow-x-auto rounded-xl border border-mist/[0.08]">
                              <table className="w-full min-w-[560px] text-left text-xs">
                                <thead className="bg-mist/[0.04] text-[10px] uppercase tracking-[0.1em] text-mist/45">
                                  <tr>
                                    <th className="px-3 py-2 font-semibold">No</th>
                                    <th className="px-3 py-2 font-semibold">Waktu (WIB)</th>
                                    <th className="px-3 py-2 font-semibold">Soil raw</th>
                                    <th className="px-3 py-2 font-semibold">Soil %</th>
                                    <th className="px-3 py-2 font-semibold">Kondisi</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-mist/[0.06]">
                                  {(detail?.samples ?? []).length === 0 ? (
                                    <tr>
                                      <td colSpan={5} className="px-3 py-4 text-mist/40">
                                        Tidak ada sampel telemetry pada sesi ini.
                                      </td>
                                    </tr>
                                  ) : (
                                    detail?.samples?.map((sample, idx) => (
                                      <SampleRow key={`${s.id}-${idx}`} sample={sample} index={idx} />
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                              <p className="text-[11px] text-mist/40">
                                {s.logPath
                                  ? `File log server: data/calibration/${s.logPath}`
                                  : "Log disimpan di server KIRA."}
                              </p>
                              <button
                                type="button"
                                onClick={() => void onDownload(s.id)}
                                disabled={downloadingId === s.id}
                                className="inline-flex items-center gap-2 rounded-full border border-aqua/30 bg-aqua/10 px-4 py-2 text-xs font-bold text-aqua-light transition-colors hover:bg-aqua/15 disabled:opacity-50"
                              >
                                {downloadingId === s.id ? (
                                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <FileText className="size-3.5" aria-hidden="true" />
                                )}
                                Unduh PDF
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-[10px] uppercase tracking-[0.12em] text-mist/35">
        {label}
      </span>
      <span className="text-mist/75">{value}</span>
    </div>
  );
}

function SampleRow({
  sample,
  index,
}: {
  sample: CalibrationSample;
  index: number;
}) {
  const tone = kondisi(sample.soilPct);
  return (
    <tr className="text-mist/70">
      <td className="px-3 py-2 text-mist/40">{index + 1}</td>
      <td className="px-3 py-2 tabular-nums">
        {timeFullFmt.format(new Date(sample.at))}
      </td>
      <td className="px-3 py-2 tabular-nums">{numFmt.format(sample.soilRaw)}</td>
      <td className={`px-3 py-2 font-semibold tabular-nums ${tone.className}`}>
        {sample.soilPct}%
      </td>
      <td className={`px-3 py-2 ${tone.className}`}>{tone.label}</td>
    </tr>
  );
}
