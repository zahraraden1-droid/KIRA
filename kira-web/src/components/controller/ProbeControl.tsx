"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ArrowDownToLine, ArrowUpToLine, Sprout } from "lucide-react";

const MIN_ANGLE = 0;
const MAX_ANGLE = 180;
const STEP = 10;

const clamp = (value: number) => Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, value));

interface Props {
  /** Sudut servo CH2 saat ini (0–180°). */
  value: number;
  /** Perbarui sudut lokal saat tuas digeser. */
  onChange: (angle: number) => void;
  /** Kirim sudut final ke robot (dipanggil saat tuas dilepas / tombol). */
  onCommit: (angle: number) => void;
  /** Dipanggil saat user mulai menyeret tuas (untuk menahan sync telemetry). */
  onDragStart?: () => void;
  disabled?: boolean;
}

/**
 * Kontrol probe tanah vertikal.
 *
 * Slider sengaja dibuat vertikal supaya arah "turunkan" benar-benar bergerak
 * ke bawah (bukan ke samping seperti slider horizontal lama). Bagian atas =
 * angkat, bagian bawah = turunkan ke media tanam.
 */
export default function ProbeControl({
  value,
  onChange,
  onCommit,
  onDragStart,
  disabled = false,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const lastAngle = useRef(value);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    lastAngle.current = value;
  }, [value]);

  const angleFromPointer = useCallback((clientY: number) => {
    const track = trackRef.current;
    if (!track) return lastAngle.current;
    const rect = track.getBoundingClientRect();
    if (rect.height <= 0) return lastAngle.current;
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    // Atas = 180° (angkat), bawah = 0° (turun).
    return clamp(Math.round((1 - ratio) * MAX_ANGLE));
  }, []);

  const handlePointer = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const next = angleFromPointer(event.clientY);
      lastAngle.current = next;
      onChange(next);
      return next;
    },
    [angleFromPointer, onChange]
  );

  const finishDrag = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    onCommit(lastAngle.current);
  }, [onCommit]);

  const nudge = useCallback(
    (delta: number) => {
      if (disabled) return;
      const next = clamp(lastAngle.current + delta);
      lastAngle.current = next;
      onChange(next);
      onCommit(next);
    },
    [disabled, onChange, onCommit]
  );

  const pct = (value / MAX_ANGLE) * 100;
  const isLowered = value < 90;

  return (
    <div className="flex flex-col items-center">
      <div className="flex w-full items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.12em] text-mist/45">
          <Sprout className="size-3.5 text-aqua" aria-hidden="true" />
          Probe tanah
        </p>
        <span className="rounded-full border border-aqua/30 bg-aqua/10 px-2 py-0.5 font-mono text-[10px] font-bold text-aqua-light">
          Servo 2 · {value}°
        </span>
      </div>

      <div className="mt-3 flex items-stretch gap-3">
        <div className="flex flex-col items-center justify-between py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-mist/40">
          <span className="flex items-center gap-1 text-teal-200">
            <ArrowUpToLine className="size-3" aria-hidden="true" />
            Angkat
          </span>
          <span className="flex items-center gap-1 text-aqua-light">
            <ArrowDownToLine className="size-3" aria-hidden="true" />
            Turun
          </span>
        </div>

        <div
          ref={trackRef}
          role="slider"
          aria-label="Sudut probe tanah"
          aria-orientation="vertical"
          aria-valuemin={MIN_ANGLE}
          aria-valuemax={MAX_ANGLE}
          aria-valuenow={value}
          aria-valuetext={`${value} derajat`}
          tabIndex={disabled ? -1 : 0}
          onPointerDown={(e) => {
            if (disabled || e.button !== 0) return;
            onDragStart?.();
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = true;
            setDragging(true);
            handlePointer(e);
          }}
          onPointerMove={(e) => {
            if (!disabled && draggingRef.current) handlePointer(e);
          }}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
              e.preventDefault();
              nudge(STEP);
            } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
              e.preventDefault();
              nudge(-STEP);
            } else if (e.key === "Home") {
              e.preventDefault();
              nudge(MAX_ANGLE - lastAngle.current);
            } else if (e.key === "End") {
              e.preventDefault();
              nudge(MIN_ANGLE - lastAngle.current);
            }
          }}
          className={`relative h-52 w-14 touch-none select-none rounded-full border border-mist/10 bg-gradient-to-b from-teal-800 via-navy to-navy shadow-[inset_0_2px_22px_var(--shadow-inset)] outline-none transition-shadow focus-visible:ring-4 focus-visible:ring-aqua/30 md:h-44 lg:h-52 ${
            disabled ? "cursor-not-allowed opacity-40" : "cursor-ns-resize"
          } ${dragging ? "ring-4 ring-aqua/25" : ""}`}
        >
          {/* Rel terisi dari bawah ke posisi sudut saat ini. */}
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-150 ${
              isLowered
                ? "bg-gradient-to-t from-aqua-dark via-aqua to-aqua-light"
                : "bg-gradient-to-t from-teal-600 via-teal-500 to-teal-300"
            }`}
            style={{ height: `${pct}%` }}
          />
          {/* Garis bantu tiap 30°. */}
          {[30, 60, 90, 120, 150].map((tick) => (
            <span
              key={tick}
              aria-hidden="true"
              className="absolute inset-x-2 h-px bg-mist/10"
              style={{ bottom: `${(tick / MAX_ANGLE) * 100}%` }}
            />
          ))}
          {/* Knob: bergerak vertikal, bukan horizontal. */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 flex size-9 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border-4 border-navy bg-gradient-to-br from-aqua-light to-aqua text-navy shadow-[0_8px_24px_-6px_rgb(var(--aqua)/0.6)] transition-[bottom] duration-150"
            style={{ bottom: `${pct}%` }}
          >
            <Sprout className="size-4" aria-hidden="true" />
          </span>
        </div>

        <div className="flex flex-col items-center justify-between py-1 font-mono text-[9px] text-mist/30">
          <span>180°</span>
          <span>0°</span>
        </div>
      </div>

      <div className="mt-3 grid w-full grid-cols-2 gap-2">
        <button
          type="button"
          disabled={disabled || value >= MAX_ANGLE}
          onClick={() => nudge(STEP)}
          className="flex touch-none items-center justify-center gap-1.5 rounded-xl border border-mist/10 bg-teal-800/80 px-2 py-2 text-xs font-semibold text-mist transition-colors hover:border-aqua/40 hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ArrowUpToLine className="size-3.5 text-aqua" aria-hidden="true" />
          Angkat
        </button>
        <button
          type="button"
          disabled={disabled || value <= MIN_ANGLE}
          onClick={() => nudge(-STEP)}
          className="flex touch-none items-center justify-center gap-1.5 rounded-xl border border-aqua/30 bg-aqua/10 px-2 py-2 text-xs font-semibold text-aqua-light transition-colors hover:bg-aqua/20 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ArrowDownToLine className="size-3.5" aria-hidden="true" />
          Turunkan
        </button>
      </div>

      <p className="mt-2 text-center text-[10px] leading-relaxed text-mist/40">
        Geser ke bawah untuk menurunkan probe ke tanah. Mode otomatis juga
        menurunkan probe saat pot terdeteksi di belakang.
      </p>
    </div>
  );
}
