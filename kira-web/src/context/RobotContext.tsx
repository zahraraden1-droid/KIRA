"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { robotClient } from "@/lib/robot-client";
import type {
  ConnectionStatus,
  RobotCommand,
  RobotTelemetry,
} from "@/lib/types";

interface RobotContextValue {
  status: ConnectionStatus;
  error: string | null;
  /** Telemetry live (diperbarui tiap ~2 detik saat terhubung). */
  telemetry: RobotTelemetry | null;
  /**
   * true bila ESP32 Dev (controller) terhubung. Bisa false walau kamera
   * online; controller tidak bisa menggerakkan apa pun tanpa Dev.
   * null = backend lama yang belum mengirim flag ini.
   */
  controllerOnline: boolean | null;
  /**
   * true bila ada perangkat (ESP32-CAM atau Dev) yang terhubung ke server.
   * Halaman controller tetap boleh dibuka saat hanya CAM online supaya relay
   * bisa dinyalakan; null = backend lama yang belum mengirim flag ini.
   */
  deviceOnline: boolean | null;
  /** Pesan terakhir dari server, mis. perintah ditolak karena controller offline. */
  notice: string | null;
  clearNotice: () => void;
  connect: (password: string) => Promise<boolean>;
  disconnect: () => void;
  resetError: () => void;
  send: (cmd: RobotCommand) => void;
}

const RobotContext = createContext<RobotContextValue | null>(null);

export function RobotProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<RobotTelemetry | null>(null);
  const [controllerOnline, setControllerOnline] = useState<boolean | null>(null);
  const [deviceOnline, setDeviceOnline] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const statusRef = useRef<ConnectionStatus>("disconnected");

  const updateStatus = useCallback((next: ConnectionStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    robotClient.onClose(() => {
      updateStatus("disconnected");
      setTelemetry(null);
      setControllerOnline(null);
      setDeviceOnline(null);
      setNotice(null);
    });
  }, [updateStatus]);

  useEffect(() => robotClient.onTelemetry(setTelemetry), []);

  // Status "ESP32 Dev terhubung" dikirim server di pesan ready/device_status.
  useEffect(
    () =>
      robotClient.onMessage((msg) => {
        if (typeof msg.controllerOnline === "boolean") {
          setControllerOnline(msg.controllerOnline);
        }
        if (typeof msg.deviceOnline === "boolean") {
          setDeviceOnline(msg.deviceOnline);
        }
        if (msg.type === "error" && typeof msg.message === "string") {
          setNotice(msg.message);
        }
      }),
    []
  );

  // Pemberitahuan perintah hilang otomatis supaya tidak menutupi UI.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const clearNotice = useCallback(() => setNotice(null), []);

  const connect = useCallback(
    async (password: string) => {
      updateStatus("connecting");
      setError(null);
      setNotice(null);
      try {
        await robotClient.connect(password);
        updateStatus("connected");
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal terhubung ke robot.");
        updateStatus("error");
        return false;
      }
    },
    [updateStatus]
  );

  const disconnect = useCallback(() => {
    robotClient.disconnect();
    updateStatus("disconnected");
    setTelemetry(null);
    setControllerOnline(null);
    setDeviceOnline(null);
    setNotice(null);
  }, [updateStatus]);

  const resetError = useCallback(() => {
    setError(null);
    if (statusRef.current === "error") updateStatus("disconnected");
  }, [updateStatus]);

  // Perintah hanya diteruskan saat benar-benar terhubung.
  const send = useCallback((cmd: RobotCommand) => {
    if (statusRef.current === "connected") robotClient.send(cmd);
  }, []);

  const value = useMemo(
    () => ({
      status,
      error,
      telemetry,
      controllerOnline,
      deviceOnline,
      notice,
      clearNotice,
      connect,
      disconnect,
      resetError,
      send,
    }),
    [
      status,
      error,
      telemetry,
      controllerOnline,
      deviceOnline,
      notice,
      clearNotice,
      connect,
      disconnect,
      resetError,
      send,
    ]
  );

  return <RobotContext.Provider value={value}>{children}</RobotContext.Provider>;
}

export function useRobot(): RobotContextValue {
  const ctx = useContext(RobotContext);
  if (!ctx) throw new Error("useRobot harus dipakai di dalam RobotProvider");
  return ctx;
}
