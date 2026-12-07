"use client";

import React from "react";
import { ChevronDown } from "lucide-react";

interface StyledSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

export function StyledSelect({
  wrapperClassName = "",
  className = "",
  children,
  ...rest
}: StyledSelectProps) {
  return (
    <div className={`relative inline-flex shrink-0 items-center ${wrapperClassName}`}>
      <select
        className={`h-9 w-full appearance-none rounded-[8px] border border-line bg-white pl-3 pr-8 text-[14px] text-ink transition-colors hover:border-ink-subtle focus:border-ink focus:outline-none cursor-pointer ${className}`}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
    </div>
  );
}
