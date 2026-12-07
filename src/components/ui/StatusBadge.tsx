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
  teal: "bg-surface text-ink border-line",
  amber: "bg-emphasis-soft text-emphasis border-emphasis-line",
  coral: "bg-surface text-negative border-line",
  slate: "bg-surface text-ink-muted border-line",
  obsidian: "bg-ink text-white border-ink",
  indigo: "bg-emphasis-soft text-emphasis border-emphasis-line",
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
    teal: "bg-ink",
    amber: "bg-emphasis",
    coral: "bg-negative",
    slate: "bg-ink-subtle",
    obsidian: "bg-white",
    indigo: "bg-emphasis",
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
