"use client";

import { useRobot } from "@/context/RobotContext";
import type { ConnectionStatus } from "@/lib/types";

const STYLES: Record<
  ConnectionStatus,
  { label: string; dot: string; wrap: string }
> = {
  disconnected: {
    label: "Robot terputus",
    dot: "bg-mist/40",
    wrap: "border-mist/10 bg-mist/[0.04] text-mist/60",
  },
  connecting: {
    label: "Menghubungkan...",
    dot: "animate-pulse bg-aqua",
    wrap: "border-aqua/30 bg-aqua/10 text-aqua-light",
  },
  connected: {
    label: "Robot terhubung",
    dot: "bg-teal-300 shadow-[0_0_12px_-1px_rgb(var(--teal-300))]",
    wrap: "border-teal-300/30 bg-teal-500/15 text-teal-200",
  },
  error: {
    label: "Gagal terhubung",
    dot: "bg-alert",
    wrap: "border-alert/30 bg-alert/10 text-danger-text",
  },
};

export default function ConnectionBadge() {
  const { status } = useRobot();
  const s = STYLES[status];

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold sm:text-sm ${s.wrap}`}
    >
      <span className={`size-2.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}
