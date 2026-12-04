"use client";

import React from "react";

type BadgeTone =
  | "teal"
  | "amber"
  | "coral"
  | "slate"
  | "obsidian"
  | "indigo";

const TONE_CLASSES: Record<BadgeTone, string> = {
  teal: "bg-[#FAFAFA] text-[#111111] border-[#E5E5E5]",
  amber: "bg-[#FFF3EE] text-[#E9501F] border-[#F9C8B8]",
  coral: "bg-[#FAFAFA] text-[#DC2626] border-[#E5E5E5]",
  slate: "bg-[#FAFAFA] text-[#4A4A4A] border-[#E5E5E5]",
  obsidian: "bg-[#111111] text-white border-[#111111]",
  indigo: "bg-[#FFF3EE] text-[#E9501F] border-[#F9C8B8]",
};

export function StatusBadge({
  tone = "slate",
  dot = false,
  children,
  className = "",
}: {
  tone?: BadgeTone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const dotColor = {
    teal: "bg-[#111111]",
    amber: "bg-[#E9501F]",
    coral: "bg-[#DC2626]",
    slate: "bg-[#8C8C8C]",
    obsidian: "bg-white",
    indigo: "bg-[#E9501F]",
  }[tone];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2 py-1 text-[14px] leading-none ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />}
      {children}
    </span>
  );
}
