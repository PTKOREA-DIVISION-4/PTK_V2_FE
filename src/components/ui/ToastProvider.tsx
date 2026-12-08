"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Info, X } from "lucide-react";

interface ToastItem {
  id: string;
  tone: "success" | "info" | "warning" | "error";
  title: string;
  description?: string;
  closing?: boolean;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, "id" | "closing">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 3;
const EXIT_MS = 180;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, closing: true } : item))
      );
      const exitTimer = setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
        timersRef.current.delete(id);
      }, EXIT_MS);
      timersRef.current.set(id, exitTimer);
    },
    [clearTimer]
  );

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id" | "closing">) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const duration = toast.tone === "error" || toast.tone === "warning" ? 4000 : 2800;

      setToasts((prev) => {
        const next = [...prev, { ...toast, id }];
        if (next.length > MAX_TOASTS) {
          const dropped = next.slice(0, next.length - MAX_TOASTS);
          dropped.forEach((d) => clearTimer(d.id));
          return next.slice(-MAX_TOASTS);
        }
        return next;
      });

      const timer = setTimeout(() => dismiss(id), duration);
      timersRef.current.set(id, timer);
    },
    [clearTimer, dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none px-4 w-full max-w-[460px]"
      >
        {toasts.map((t) => {
          const icon =
            t.tone === "success" ? (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
                <Check className="h-3 w-3 stroke-[2.5]" />
              </span>
            ) : t.tone === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-negative" />
            ) : t.tone === "warning" ? (
              <Info className="h-4 w-4 shrink-0 text-emphasis" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-line" />
            );

          return (
            <div
              key={t.id}
              className={`pointer-events-auto inline-flex max-w-full items-center gap-2.5 rounded-[8px] border border-white/10 bg-ink px-3.5 py-2.5 text-white shadow-[0_12px_28px_rgba(17,17,17,0.22)] transition-all duration-150 ${
                t.closing ? "opacity-0 translate-y-1.5 scale-[0.98]" : "toast-enter"
              }`}
            >
              {icon}
              <div className="min-w-0 flex-1">
                <p className="break-keep text-[13px] font-medium leading-snug text-white">
                  {t.title}
                </p>
                {t.description && (
                  <p className="mt-0.5 break-keep text-[12px] leading-snug text-line/80">
                    {t.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="알림 닫기"
                onClick={() => dismiss(t.id)}
                className="ml-1 shrink-0 rounded-[8px] p-1 text-ink-subtle transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
