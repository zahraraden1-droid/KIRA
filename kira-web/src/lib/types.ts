import type { PredictResult } from "./vision";

export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export type MoveDir = "forward" | "backward" | "left" | "right" | "stop";
export type ProbeDir = "up" | "down";
/** CH0 = kamera naik/turun, CH1 = kamera putar kiri/kanan. */
export type CameraDir = "up" | "down" | "left" | "right";
export type RobotMode = "manual" | "auto";

export type RobotCommand =
  | { type: "move"; dir: MoveDir; speed?: number }
  | { type: "mode"; mode: RobotMode }
  | { type: "probe"; dir: ProbeDir }
  | { type: "camera"; dir: CameraDir }
  | { type: "servo"; ch0?: number; ch1?: number; ch2?: number }
  | { type: "ai"; armed: boolean; target?: string }
  | { type: "capture" }
  | { type: "power"; on: boolean }
  | { type: "preview"; on: boolean; fps?: number }
  | {
      type: "cam";
      cmd: "arm" | "stop" | "trigger" | "target" | "interval";
      target?: string;
      ms?: number;
    };

/** Metadata file mapping jalur otomatis (satu file aktif, bisa diganti). */
export interface MappingMeta {
  filename: string;
  size: number;
  updatedAt: string;
  name?: string;
  steps: number;
  loop: boolean;
}

export interface MappingPayload {
  mapping: unknown;
  meta: MappingMeta;
}

export interface PlantSnapshot {
  id: string;
  plantName: string;
  imageUrl: string;
  /** Waktu foto diambil, format ISO 8601 */
  capturedAt: string;
  /** Class hasil analisis ML (setelah backend memanggil ML service). */
  class?: string;
  /** Confidence hasil analisis ML (0-1). */
  confidence?: number;
  /** Hasil analisis model ML yang dikirim backend bersama snapshot. */
  analysis?: PredictResult;
}

/** Kondisi terakhir robot, dikirim ESP32 Dev tiap ~2 detik. */
export interface RobotTelemetry {
  soil: number;
  soilRaw: number;
  /** Jarak objek di depan dari HC-SR04 (cm). 0 bila tidak ada pantulan. */
  distance?: number;
  /** false bila sensor ultrasonik tidak menerima pantulan. */
  distanceValid?: boolean;
  /** true bila objek lebih dekat dari ambang firmware (default 20 cm). */
  obstacle?: boolean;
  /** Jarak objek di belakang (HC-SR04 belakang) dalam cm. */
  rearDistance?: number;
  /** false bila sensor ultrasonik belakang tidak menerima pantulan. */
  rearDistanceValid?: boolean;
  /** true bila objek belakang lebih dekat dari ambang aman. */
  rearObstacle?: boolean;
  /** Mode robot saat ini. */
  mode?: RobotMode;
  /** Fase state machine otomatis (mis. patrol, avoid, probe). */
  autoState?: string;
  /** Nama mapping yang dimuat firmware. */
  mappingName?: string;
  /** Jumlah langkah mapping yang dimuat. */
  mappingSteps?: number;
  /** Probe diturunkan otomatis karena pot terdeteksi di belakang. */
  probeAuto?: boolean;
  /** Sudut servo CH0 (independen). */
  ch0: number;
  /** Sudut servo CH1 (independen). */
  ch1: number;
  /** Sudut servo CH2 (independen). */
  ch2: number;
  /** Duty motor L298N kiri: positif maju, negatif mundur, 0 berhenti. */
  motor?: number;
  /** Target duty yang sedang dituju motor kiri. */
  motorTarget?: number;
  /** Duty motor L298N kiri (kanal A). */
  motorLeft?: number;
  /** Duty motor L298N kanan (kanal B). */
  motorRight?: number;
  /** Target duty motor kiri. */
  motorLeftTarget?: number;
  /** Target duty motor kanan. */
  motorRightTarget?: number;
  camOnline: boolean;
  camArmed: boolean;
  camBusy: boolean;
  camTarget?: string;
  /** Relay daya robot (controller + L298N) menyala. */
  robotPower?: boolean;
  rssi: number;
  uptime: number;
  createdAt: string;
}
