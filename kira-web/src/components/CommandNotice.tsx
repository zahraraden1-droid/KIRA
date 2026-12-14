"use client";

import { AlertTriangle, X } from "lucide-react";

interface Props {
  message: string;
  onClose: () => void;
}

/**
 * Pemberitahuan perintah yang ditolak server, mis. saat ESP32 Dev (controller)
 * sedang offline sehingga gerak/servo tidak mungkin diteruskan. Tanpa ini,
 * dashboard lama hanya menampilkan ack "terkirim" walau robot tidak menerima
 * perintah apa pun.
 */
export default function CommandNotice({ message, onClose }: Props) {
  return (
    <div
      role="alert"
      className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-xl items-start gap-3 rounded-2xl border border-alert/30 bg-[rgb(var(--burgundy))]/95 px-4 py-3 text-xs leading-relaxed text-earth shadow-[0_20px_60px_-25px_rgb(var(--burgundy))] backdrop-blur"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-earth" aria-hidden="true" />
      <p className="flex-1">{message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup pemberitahuan"
        className="rounded-md p-0.5 text-earth/60 transition-colors hover:bg-earth/10 hover:text-earth"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
