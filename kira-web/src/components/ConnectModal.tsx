"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useRobot } from "@/context/RobotContext";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ConnectModal({ open, onClose }: Props) {
  const { connect, status, error, resetError } = useRobot();
  const [password, setPassword] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const connecting = status === "connecting";

  useEffect(() => {
    if (open) {
      resetError();
      setPassword("");
      inputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || connecting) return;
    const ok = await connect(password);
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-burgundy/55 p-4 backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-title"
        className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-earth/15 bg-teal-900 p-6 shadow-[0_35px_110px_-40px_rgb(var(--burgundy))]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-earth/50 to-transparent"
        />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="connect-title"
              className="font-display text-xl font-bold text-mist"
            >
              Hubungkan robot
            </h2>
            <p className="mt-1 text-sm text-mist/50">
              Masukkan password robot KIRA untuk mulai mengendalikannya.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-full p-1.5 text-mist/50 transition-colors hover:bg-mist/5 hover:text-mist"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={submit} className="mt-5">
          <label
            htmlFor="robot-password"
            className="text-sm font-medium text-mist/70"
          >
            Password robot
          </label>
          <input
            ref={inputRef}
            id="robot-password"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "connect-error" : undefined}
            className="mt-1.5 w-full rounded-xl border border-mist/10 bg-navy/60 px-3 py-2.5 text-mist outline-none transition-colors placeholder:text-mist/30 focus:border-aqua/60"
          />
          {error && (
            <p id="connect-error" className="mt-2 text-sm text-danger-text">
              {error}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-semibold text-mist/60 transition-colors hover:bg-mist/5 hover:text-mist"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!password || connecting}
              className="rounded-full bg-aqua px-5 py-2 text-sm font-bold text-navy transition-colors hover:bg-aqua-light disabled:opacity-40"
            >
              {connecting ? "Menghubungkan..." : "Hubungkan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
