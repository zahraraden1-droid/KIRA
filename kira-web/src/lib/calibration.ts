import { API_URL, robotClient } from "./robot-client";

export type CalibrationStatus = "ok" | "offline" | "kosong" | "gagal" | string;

export interface CalibrationSample {
  at: string;
  soilRaw: number;
  soilPct: number;
}

/** Satu sesi log kalibrasi (otomatis tiap 30 menit). */
export interface CalibrationSession {
  id: string;
  startedAt: string;
  endedAt: string;
  date: string;
  time: string;
  deviceId?: string;
  status: CalibrationStatus;
  reason?: string;
  samples?: CalibrationSample[];
  avgRaw: number;
  avgPct: number;
  minRaw: number;
  maxRaw: number;
  dry: boolean;
  deltaPct?: number;
  mode?: string;
  probeAngle: number;
  distanceCm: number;
  logPath?: string;
}

export interface CalibrationList {
  sessions: CalibrationSession[];
  nextRunAt: string;
  intervalMinutes: number;
  windowSeconds: number;
  dryPct: number;
}

function authHeaders(): Record<string, string> {
  const token = robotClient.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    /* body bukan JSON */
  }
  return fallback;
}

function ensureAPI() {
  if (!API_URL) {
    throw new Error("Alamat backend KIRA belum dikonfigurasi (NEXT_PUBLIC_API_URL kosong).");
  }
}

/** Daftar sesi terbaru + jadwal sesi otomatis berikutnya. */
export async function fetchCalibrationSessions(limit = 60): Promise<CalibrationList> {
  ensureAPI();
  const res = await fetch(`${API_URL}/api/calibration/sessions?limit=${limit}`, {
    headers: { ...authHeaders(), Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await readError(res, "Gagal memuat log kalibrasi."));
  }
  return (await res.json()) as CalibrationList;
}

/** Satu sesi lengkap dengan rincian sampel. */
export async function fetchCalibrationSession(id: string): Promise<CalibrationSession> {
  ensureAPI();
  const res = await fetch(
    `${API_URL}/api/calibration/sessions/${encodeURIComponent(id)}`,
    { headers: { ...authHeaders(), Accept: "application/json" }, cache: "no-store" }
  );
  if (!res.ok) {
    throw new Error(await readError(res, "Gagal memuat sesi kalibrasi."));
  }
  const data = (await res.json()) as { session: CalibrationSession };
  return data.session;
}

/** Jalankan satu sesi sekarang (menunggu jendela sampling selesai). */
export async function runCalibrationNow(): Promise<CalibrationSession> {
  ensureAPI();
  const res = await fetch(`${API_URL}/api/calibration/run`, {
    method: "POST",
    headers: { ...authHeaders(), Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(await readError(res, "Gagal menjalankan sesi kalibrasi."));
  }
  const data = (await res.json()) as { session: CalibrationSession };
  return data.session;
}

/** Unduh laporan PDF satu sesi (token dikirim lewat header). */
export async function downloadCalibrationPdf(id: string): Promise<void> {
  ensureAPI();
  const res = await fetch(
    `${API_URL}/api/calibration/sessions/${encodeURIComponent(id)}/pdf`,
    { headers: authHeaders() }
  );
  if (!res.ok) {
    throw new Error(await readError(res, "Gagal mengunduh PDF."));
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `kalibrasi-probe-${id}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
