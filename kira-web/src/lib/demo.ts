import type { RobotTelemetry } from "./types";

/**
 * Telemetri contoh untuk mode tanpa backend (NEXT_PUBLIC_API_URL kosong).
 * Dipakai kartu indikator di beranda supaya tampilan tetap hidup saat demo.
 * Selalu diberi label "Contoh" di UI agar tidak disangka data asli.
 */
export const DEMO_TELEMETRY: RobotTelemetry = {
  soil: 64,
  soilRaw: 1830,
  distance: 86,
  distanceValid: true,
  obstacle: false,
  rearDistance: 118,
  rearDistanceValid: true,
  rearObstacle: false,
  mode: "manual",
  ch0: 90,
  ch1: 90,
  ch2: 90,
  motor: 140,
  motorTarget: 140,
  motorLeft: 140,
  motorRight: 140,
  motorLeftTarget: 140,
  motorRightTarget: 140,
  camOnline: true,
  camArmed: false,
  camBusy: false,
  robotPower: true,
  rssi: -58,
  uptime: 642,
  createdAt: "2026-01-01T00:00:00.000Z",
};
