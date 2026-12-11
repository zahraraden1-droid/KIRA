"use client";

import { Bot, Camera, Gauge, MoveDown, MoveUp, Sprout } from "lucide-react";
import type { RobotMode } from "@/lib/types";

const STOP_CM = 20;
const WARN_CM = 50;

const COLORS = {
  // Mengikuti tema (gelap/terang) lewat CSS variable di globals.css.
  safe: "rgb(var(--safe))",
  warn: "rgb(var(--warn))",
  danger: "rgb(var(--alert))",
  unknown: "rgb(var(--teal-500))",
  mist: "rgb(var(--mist))",
  aqua: "rgb(var(--aqua))",
  // Selalu terang: dipakai di atas badan robot yang berwarna olive/kelp.
  onBody: "#F2EDE7",
  navy: "#1C1E11",
};

function toneOf(distance: number | undefined, valid: boolean | undefined) {
  if (valid !== true || typeof distance !== "number" || distance < 0) {
    return { color: COLORS.unknown, label: "tanpa data", action: "—" };
  }
  if (distance <= STOP_CM) {
    return { color: COLORS.danger, label: `${Math.round(distance)} cm`, action: "stop" };
  }
  if (distance <= WARN_CM) {
    return { color: COLORS.warn, label: `${Math.round(distance)} cm`, action: "pelan" };
  }
  return {
    color: COLORS.safe,
    label: `${Math.round(distance)} cm`,
    action: "jalan",
  };
}

function motorLabel(value: number) {
  if (value > 0) return "Maju";
  if (value < 0) return "Mundur";
  return "Diam";
}

interface Props {
  left: number;
  right: number;
  frontDistance?: number;
  frontValid?: boolean;
  rearDistance?: number;
  rearValid?: boolean;
  probeAngle: number;
  cameraTilt: number;
  cameraPan: number;
  mode: RobotMode;
  power: boolean;
  autoState?: string;
}

/**
 * Ilustrasi kokpit robot dari atas:
 * - arah motor kiri/kanan terpisah di kedua sisi,
 * - ultrasonik depan & belakang dengan skala jarak,
 * - kamera pan/tilt di depan,
 * - probe tanah turun secara vertikal ke media tanam.
 */
export default function RobotSchematic({
  left,
  right,
  frontDistance,
  frontValid,
  rearDistance,
  rearValid,
  probeAngle,
  cameraTilt,
  cameraPan,
  mode,
  power,
  autoState,
}: Props) {
  const front = toneOf(frontDistance, frontValid);
  const rear = toneOf(rearDistance, rearValid);
  const probeDown = probeAngle < 90;
  const probeTipY = 196 + (1 - probeAngle / 180) * 46;
  const tiltOffset = ((cameraTilt - 90) / 90) * 4;
  const leftMoving = left !== 0;
  const rightMoving = right !== 0;
  const leftColor = left < 0 ? COLORS.warn : COLORS.safe;
  const rightColor = right < 0 ? COLORS.warn : COLORS.safe;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist/45">
            <Bot className="size-3.5 text-aqua" aria-hidden="true" />
            Visual robot
          </p>
          <p className="mt-0.5 text-xs text-mist/45">
            Arah motor, ultrasonik, kamera, dan probe dalam satu pandangan.
          </p>
        </div>
        <span className="rounded-full border border-mist/10 bg-navy/50 px-2.5 py-1 font-mono text-[10px] font-semibold text-mist/55">
          {mode === "auto" ? `AUTO${autoState ? ` · ${autoState}` : ""}` : "MANUAL"}
        </span>
      </div>

      <div className="relative mt-3 flex flex-1 items-center justify-center overflow-hidden rounded-2xl border border-earth/[0.08] bg-[radial-gradient(circle_at_50%_35%,rgb(var(--olive)/0.2),transparent_62%)]">
        <svg
          viewBox="0 0 380 300"
          role="img"
          aria-label={`Robot KIRA. Motor kiri ${motorLabel(left)}, motor kanan ${motorLabel(
            right
          )}. Jarak depan ${front.label}, jarak belakang ${rear.label}. Probe ${
            probeDown ? "turun" : "naik"
          }.`}
          className="mx-auto block h-auto w-full max-w-[380px]"
        >
          <defs>
            <linearGradient id="kiraBody" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#71774B" />
              <stop offset="0.55" stopColor="#383C23" />
              <stop offset="1" stopColor="#1C1E11" />
            </linearGradient>
            <linearGradient id="kiraTrack" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#3E0911" />
              <stop offset="0.5" stopColor="#85383E" />
              <stop offset="1" stopColor="#3E0911" />
            </linearGradient>
            <radialGradient id="kiraGlow" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor={COLORS.aqua} stopOpacity="0.5" />
              <stop offset="1" stopColor={COLORS.aqua} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Media tanam di bawah probe */}
          <ellipse cx="300" cy="260" rx="48" ry="15" fill="rgb(var(--soil))" opacity="0.7" />
          <path
            d="M262 258 q12 -9 24 0 M286 262 q11 -9 22 0 M306 256 q10 -8 20 0"
            fill="none"
            stroke="#71774B"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.9"
          />
          <path
            d="M316 247 q8 -12 0 -20 M322 248 q13 -10 8 -24"
            fill="none"
            stroke="#A7B07C"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* Gelombang ultrasonik depan */}
          <g opacity={frontValid ? 1 : 0.28}>
            <path
              d="M154 64 Q190 30 226 64"
              fill="none"
              stroke={front.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="5 7"
            />
            <path
              d="M142 52 Q190 12 238 52"
              fill="none"
              stroke={front.color}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="4 9"
              opacity="0.5"
            />
          </g>
          <rect
            x="180"
            y="66"
            width="20"
            height="11"
            rx="3.5"
            fill={front.color}
            opacity="0.95"
          />

          {/* Gelombang ultrasonik belakang */}
          <g opacity={rearValid ? 1 : 0.28}>
            <path
              d="M154 236 Q190 270 226 236"
              fill="none"
              stroke={rear.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="5 7"
            />
            <path
              d="M142 248 Q190 288 238 248"
              fill="none"
              stroke={rear.color}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="4 9"
              opacity="0.5"
            />
          </g>
          <rect
            x="180"
            y="224"
            width="20"
            height="11"
            rx="3.5"
            fill={rear.color}
            opacity="0.95"
          />

          {/* Bayangan bodi */}
          <ellipse cx="190" cy="212" rx="78" ry="16" fill="#000" opacity="0.35" />

          {/* Roda / track kiri & kanan */}
          <g>
            <rect
              x="108"
              y="86"
              width="30"
              height="124"
              rx="15"
              fill="url(#kiraTrack)"
              stroke="#D7CAB7"
              strokeWidth="1.5"
            />
            <rect
              x="242"
              y="86"
              width="30"
              height="124"
              rx="15"
              fill="url(#kiraTrack)"
              stroke="#D7CAB7"
              strokeWidth="1.5"
            />
            {[104, 120, 136, 152, 168, 184].map((y) => (
              <g key={y}>
                <line
                  x1="114"
                  y1={y}
                  x2="132"
                  y2={y}
                  stroke="#D7CAB7"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity="0.8"
                />
                <line
                  x1="248"
                  y1={y}
                  x2="266"
                  y2={y}
                  stroke="#D7CAB7"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity="0.8"
                />
              </g>
            ))}
          </g>

          {/* Arah motor kiri */}
          <g
            transform={`translate(123 148) ${left < 0 ? "scale(1 -1)" : ""}`}
            opacity={leftMoving ? 1 : 0.3}
          >
            <line
              x1="0"
              y1="22"
              x2="0"
              y2="-20"
              stroke={leftColor}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M-7 -13 L0 -23 L7 -13"
              fill="none"
              stroke={leftColor}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Arah motor kanan */}
          <g
            transform={`translate(257 148) ${right < 0 ? "scale(1 -1)" : ""}`}
            opacity={rightMoving ? 1 : 0.3}
          >
            <line
              x1="0"
              y1="22"
              x2="0"
              y2="-20"
              stroke={rightColor}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M-7 -13 L0 -23 L7 -13"
              fill="none"
              stroke={rightColor}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Bodi utama */}
          <rect
            x="138"
            y="76"
            width="104"
            height="144"
            rx="26"
            fill="url(#kiraBody)"
            stroke="#D7CAB7"
            strokeWidth="1.5"
          />
          <rect
            x="150"
            y="92"
            width="80"
            height="110"
            rx="18"
            fill="#1C1E11"
            stroke="#71774B"
            strokeWidth="1"
          />

          {/* Kamera pan/tilt di depan */}
          <circle cx="190" cy="92" r="17" fill="url(#kiraGlow)" opacity="0.9" />
          <g
            transform={`translate(0 ${tiltOffset}) rotate(${cameraPan - 90} 190 92)`}
          >
            <rect
              x="172"
              y="84"
              width="36"
              height="16"
              rx="5"
              fill="#1C1E11"
              stroke="#D7CAB7"
              strokeWidth="1.5"
            />
            <circle cx="201" cy="92" r="4.5" fill={COLORS.aqua} />
            <circle cx="201" cy="92" r="2" fill={COLORS.onBody} />
          </g>
          <text
            x="190"
            y="72"
            textAnchor="middle"
            fontSize="7"
            fill={COLORS.onBody}
            opacity="0.45"
            letterSpacing="1"
          >
            KAMERA SERVO 0/1
          </text>

          {/* Detail bodi */}
          <text
            x="190"
            y="128"
            textAnchor="middle"
            fontSize="16"
            fontWeight="700"
            fill={COLORS.onBody}
            opacity="0.85"
            letterSpacing="3"
          >
            KIRA
          </text>
          <line
            x1="166"
            y1="140"
            x2="214"
            y2="140"
            stroke="#D7CAB7"
            strokeWidth="1"
          />
          <circle cx="176" cy="154" r="3" fill={COLORS.aqua} opacity="0.85" />
          <circle cx="190" cy="154" r="3" fill={COLORS.aqua} opacity="0.55" />
          <circle cx="204" cy="154" r="3" fill={COLORS.aqua} opacity="0.25" />

          {/* Status daya */}
          <rect
            x="162"
            y="176"
            width="56"
            height="14"
            rx="7"
            fill={power ? "rgba(167,176,124,0.18)" : "rgba(192,112,118,0.18)"}
            stroke={power ? "#71774B" : "#85383E"}
            strokeWidth="1"
          />
          <circle
            cx="170"
            cy="183"
            r="3"
            fill={power ? COLORS.safe : COLORS.danger}
          />
          <text
            x="197"
            y="186"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill={power ? COLORS.safe : COLORS.danger}
            letterSpacing="1"
          >
            {power ? "DAYA ON" : "DAYA OFF"}
          </text>

          {/* Dudukan probe + rod vertikal ke bawah */}
          <line
            x1="242"
            y1="186"
            x2="292"
            y2="186"
            stroke="#D7CAB7"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <rect
            x="286"
            y="178"
            width="12"
            height="16"
            rx="3"
            fill="#1C1E11"
            stroke="#71774B"
            strokeWidth="1"
          />
          <line
            x1="292"
            y1="194"
            x2="292"
            y2={probeTipY}
            stroke={probeDown ? COLORS.aqua : COLORS.safe}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d={`M292 ${probeTipY} l-5 9 h10 z`}
            fill={probeDown ? COLORS.aqua : COLORS.safe}
          />
          <text
            x="300"
            y="220"
            fontSize="7"
            fill={probeDown ? COLORS.aqua : COLORS.safe}
            fontWeight="700"
            letterSpacing="0.8"
          >
            PROBE {probeAngle}°
          </text>
          <text
            x="300"
            y="230"
            fontSize="6.5"
            fill={COLORS.mist}
            opacity="0.4"
            letterSpacing="0.5"
          >
            {probeDown ? "TURUN" : "ANGKAT"}
          </text>

          {/* Label jarak */}
          <text
            x="190"
            y="22"
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill={front.color}
          >
            DEPAN · {front.label}
          </text>
          <text
            x="190"
            y="35"
            textAnchor="middle"
            fontSize="6.5"
            fill={COLORS.mist}
            opacity="0.45"
            letterSpacing="1"
          >
            {front.action.toUpperCase()}
          </text>
          <text
            x="190"
            y="278"
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill={rear.color}
          >
            BELAKANG · {rear.label}
          </text>
          <text
            x="190"
            y="290"
            textAnchor="middle"
            fontSize="6.5"
            fill={COLORS.mist}
            opacity="0.45"
            letterSpacing="1"
          >
            {rear.action.toUpperCase()}
          </text>

          {/* Kiri / kanan */}
          <text
            x="123"
            y="80"
            textAnchor="middle"
            fontSize="7"
            fontWeight="700"
            fill={leftColor}
            letterSpacing="1"
          >
            {motorLabel(left).toUpperCase()}
          </text>
          <text
            x="257"
            y="80"
            textAnchor="middle"
            fontSize="7"
            fontWeight="700"
            fill={rightColor}
            letterSpacing="1"
          >
            {motorLabel(right).toUpperCase()}
          </text>
        </svg>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-4">
        <div className="rounded-xl border border-mist/[0.06] bg-navy/40 px-2.5 py-2">
          <p className="flex items-center gap-1 text-mist/40">
            <Gauge className="size-3 text-teal-300" aria-hidden="true" />
            Motor kiri
          </p>
          <p className="mt-0.5 font-mono font-semibold text-mist">
            {motorLabel(left)} · {left}
          </p>
        </div>
        <div className="rounded-xl border border-mist/[0.06] bg-navy/40 px-2.5 py-2">
          <p className="flex items-center gap-1 text-mist/40">
            <Gauge className="size-3 text-teal-300" aria-hidden="true" />
            Motor kanan
          </p>
          <p className="mt-0.5 font-mono font-semibold text-mist">
            {motorLabel(right)} · {right}
          </p>
        </div>
        <div className="rounded-xl border border-mist/[0.06] bg-navy/40 px-2.5 py-2">
          <p className="flex items-center gap-1 text-mist/40">
            <Camera className="size-3 text-teal-300" aria-hidden="true" />
            Kamera
          </p>
          <p className="mt-0.5 font-mono font-semibold text-mist">
            Tilt {cameraTilt}° · Pan {cameraPan}°
          </p>
        </div>
        <div className="rounded-xl border border-mist/[0.06] bg-navy/40 px-2.5 py-2">
          <p className="flex items-center gap-1 text-mist/40">
            <Sprout className="size-3 text-aqua" aria-hidden="true" />
            Probe servo 2
          </p>
          <p className="mt-0.5 flex items-center gap-1 font-mono font-semibold text-aqua">
            {probeDown ? (
              <MoveDown className="size-3" aria-hidden="true" />
            ) : (
              <MoveUp className="size-3" aria-hidden="true" />
            )}
            {probeDown ? "Turun" : "Angkat"} · {probeAngle}°
          </p>
        </div>
      </div>
    </div>
  );
}
