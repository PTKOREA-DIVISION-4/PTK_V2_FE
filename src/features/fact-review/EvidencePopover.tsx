"use client";

import React from "react";
import type { ProjectBundle, SlideDraft } from "@/lib/types";

export interface EvidenceInfo {
  title?: string;
  quote?: string;
  fullContent?: string;
  sourceName?: string;
  channel?: string;
  sourceUrl?: string | null;
  publishedAt?: string | null;
  sentiment?: string | null;
  factId?: string | null;
  thumbnailUrl?: string | null;
}

export function findEvidenceForText(
  _text: string,
  _slide: SlideDraft,
  _bundle: ProjectBundle
): EvidenceInfo | null {
  return null;
}

export function EvidenceHoverWrap({
  children,
  className,
}: {
  evidence: EvidenceInfo | null;
  onSelectFact?: (factId: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}
