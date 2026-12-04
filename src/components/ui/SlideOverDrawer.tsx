"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: SlideOverDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35 transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-xl bg-white h-full border-l border-[#E5E5E5] flex flex-col shadow-[0_8px_24px_rgba(17,17,17,0.12)]">
        <div className="px-6 py-4 bg-white border-b border-[#E5E5E5] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold text-[#111111] truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[14px] text-[#8C8C8C] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[8px] text-[#8C8C8C] hover:text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 bg-white">{children}</div>
        {footer && (
          <div className="px-6 py-3.5 border-t border-[#E5E5E5] bg-[#FAFAFA]">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
