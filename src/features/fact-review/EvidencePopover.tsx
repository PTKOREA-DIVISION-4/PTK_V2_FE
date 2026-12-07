"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ExternalLink, FileText } from "lucide-react";
import type { ProjectBundle, SlideDraft } from "@/lib/types";
import { resolveMediaUrl } from "@/lib/api";
import { channelDisplayName } from "@/components/ui/ChannelBadge";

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

function normalizeText(raw: string): string {
  return raw
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/[“”"'‘’`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function tokenize(raw: string): string[] {
  const cleaned = normalizeText(raw);
  const parts = cleaned.split(/[\s,.;:!?/()[\]·\-→]+/).filter((t) => t.length >= 2);
  return Array.from(new Set(parts));
}

export function findEvidenceForText(
  text: string,
  slide: SlideDraft,
  bundle: ProjectBundle
): EvidenceInfo | null {
  const norm = normalizeText(text);
  if (!norm || norm === "-") return null;
  const tokens = tokenize(norm);

  // 1. Check slide's own EVIDENCE_INDEX visual asset first (e.g. VOC full source index)
  for (const ast of slide.visual_assets || []) {
    if (ast.asset_type !== "EVIDENCE_INDEX") continue;
    const items = Array.isArray(ast.metadata?.items)
      ? (ast.metadata?.items as Array<Record<string, unknown>>)
      : [];
    for (const item of items) {
      const q = normalizeText(String(item.quote || ""));
      const t = normalizeText(String(item.title || ""));
      const full = String(item.full_content || "");
      const subHit =
        (q && (norm.includes(q.slice(0, 14)) || q.includes(norm.slice(0, 14)))) ||
        (t && (norm.includes(t.slice(0, 14)) || t.includes(norm.slice(0, 14))));
      const shared = tokenize(`${q} ${t}`).filter((tk) => tokens.includes(tk)).length;
      if (subHit || shared >= 2) {
        return {
          title: String(item.title || "") || undefined,
          quote: String(item.quote || "") || undefined,
          fullContent: full || undefined,
          channel: String(item.channel || "") || undefined,
          sourceName: String(item.channel || "수집 원문"),
          sourceUrl: item.source_url ? String(item.source_url) : null,
          publishedAt: item.published_at ? String(item.published_at) : null,
          sentiment: item.sentiment ? String(item.sentiment) : null,
          thumbnailUrl: item.thumbnail_path
            ? resolveMediaUrl(bundle.project.id, String(item.thumbnail_path))
            : null,
        };
      }
    }
  }

  // 2. Check slide bullets for matching claim / evidence_quote
  for (const b of slide.bullets || []) {
    if (!b.evidence_quote && !b.source_url && !b.source_name && !b.fact_id) continue;
    const bClaim = normalizeText(b.claim || "");
    const bQuote = normalizeText(b.evidence_quote || "");
    const directHit =
      (bClaim && (bClaim.includes(norm.slice(0, 14)) || norm.includes(bClaim.slice(0, 14)))) ||
      (bQuote && (bQuote.includes(norm.slice(0, 14)) || norm.includes(bQuote.slice(0, 14))));
    const shared = tokenize(`${bClaim} ${bQuote}`).filter((tk) => tokens.includes(tk)).length;
    if (directHit || shared >= 2) {
      const linkedSrc = (bundle.sources || []).find(
        (s) => b.source_url && s.source_url && s.source_url === b.source_url
      );
      return {
        title: linkedSrc?.title || b.source_name || "핵심 근거",
        quote: b.evidence_quote || b.claim,
        fullContent: linkedSrc?.content ? linkedSrc.content.slice(0, 320) : undefined,
        sourceName: b.source_name || linkedSrc?.channel || undefined,
        channel: linkedSrc?.channel || undefined,
        sourceUrl: b.source_url || linkedSrc?.source_url || null,
        publishedAt: linkedSrc?.published_at?.slice(0, 10) || null,
        factId: b.fact_id || null,
        thumbnailUrl: linkedSrc?.thumbnail_url ?? null,
      };
    }
  }

  // 3. Match against bundle.sources (prioritize same section_code first)
  const sources = [...(bundle.sources || [])].sort((a, b) => {
    const aSame = a.section_code === slide.section_code ? 0 : 1;
    const bSame = b.section_code === slide.section_code ? 0 : 1;
    return aSame - bSame;
  });

  let bestSrc: (typeof sources)[number] | null = null;
  let bestScore = 0;
  for (const src of sources) {
    const hay = normalizeText(`${src.title} ${src.evidence_quote || ""} ${src.content.slice(0, 260)}`);
    if (!hay) continue;
    const eq = normalizeText(src.evidence_quote || "");
    const exactSub =
      (eq && (norm.includes(eq.slice(0, 14)) || eq.includes(norm.slice(0, 14)))) ||
      (hay.includes(norm.slice(0, 16)) && norm.length >= 12);
    const hitCount = tokens.filter((tk) => hay.includes(tk)).length;
    const score = (exactSub ? 4 : 0) + hitCount + (src.section_code === slide.section_code ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestSrc = src;
    }
  }

  if (bestSrc && bestScore >= 2) {
    return {
      title: bestSrc.title,
      quote: bestSrc.evidence_quote || undefined,
      fullContent: bestSrc.content ? bestSrc.content.slice(0, 320) : undefined,
      sourceName: bestSrc.channel,
      channel: bestSrc.channel,
      sourceUrl: bestSrc.source_url || null,
      publishedAt: bestSrc.published_at ? bestSrc.published_at.slice(0, 10) : null,
      sentiment: bestSrc.sentiment,
      thumbnailUrl: bestSrc.thumbnail_url ?? null,
    };
  }

  // 4. Fallback to SNS posts
  for (const post of bundle.sns_top_posts || []) {
    const cap = normalizeText(`${post.brand_label} ${post.caption}`);
    const hits = tokens.filter((tk) => cap.includes(tk)).length;
    if (hits >= 2) {
      return {
        title: `${post.brand_label} (${post.platform})`,
        quote: post.caption.slice(0, 180),
        fullContent: post.key_takeaway || post.caption.slice(0, 260),
        channel: post.platform,
        sourceName: `${post.brand_label} 공식 SNS`,
        sourceUrl: post.post_url || null,
        publishedAt: post.published_at ? post.published_at.slice(0, 10) : null,
        thumbnailUrl: post.media_url ?? null,
      };
    }
  }

  return null;
}

const SENTIMENT_LABEL: Record<string, { text: string; cls: string }> = {
  POSITIVE: { text: "긍정", cls: "bg-white text-ink border-line" },
  NEGATIVE: { text: "우려/부정", cls: "bg-emphasis-soft text-emphasis border-emphasis-line" },
  MIXED: { text: "복합", cls: "bg-white text-ink-muted border-line" },
  NEUTRAL: { text: "중립", cls: "bg-white text-ink-subtle border-line" },
};

export function EvidenceHoverWrap({
  evidence,
  disabled,
  onSelectFact,
  className,
  children,
}: {
  evidence: EvidenceInfo | null;
  disabled?: boolean;
  onSelectFact?: (factId: string) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; placement: "above" | "below" }>({
    left: 16,
    top: 16,
    placement: "above",
  });
  const closeTimer = useRef<number | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const clearTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  useEffect(() => () => clearTimer(), []);

  if (!evidence || disabled) {
    return <div className={className}>{children}</div>;
  }

  const showPopover = () => {
    clearTimer();
    const el = anchorRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const popW = 340;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
    const placeAbove = rect.top > 250;
    const top = placeAbove ? rect.top - 8 : Math.min(window.innerHeight - 240, rect.bottom + 8);
    setCoords({ left: clampedLeft, top, placement: placeAbove ? "above" : "below" });
    setOpen(true);
  };

  const scheduleClose = () => {
    clearTimer();
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
    }, 180);
  };

  const sentBadge = evidence.sentiment ? SENTIMENT_LABEL[evidence.sentiment] : undefined;

  return (
    <div
      ref={anchorRef}
      onMouseEnter={showPopover}
      onMouseLeave={scheduleClose}
      className={`group/ev relative transition-colors ${className ?? ""}`}
    >
      {children}
      <span
        aria-hidden="true"
        title="근거 보기"
        className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emphasis opacity-0 transition-opacity group-hover/ev:opacity-100"
      />
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onMouseEnter={clearTimer}
            onMouseLeave={scheduleClose}
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform: coords.placement === "above" ? "translateY(-100%)" : "none",
            }}
            className="fixed z-[9999] w-[340px] rounded-[8px] border border-line bg-white p-3.5 text-left shadow-[0_8px_24px_rgba(17,17,17,0.12)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[8px] bg-emphasis-soft px-1.5 py-0.5 text-[12px] font-semibold text-emphasis">
                  <FileText className="h-3 w-3" />
                  수집 근거
                </span>
                {(evidence.channel || evidence.sourceName) && (
                  <span className="truncate text-[14px] font-semibold text-ink-muted">
                    {channelDisplayName(evidence.channel || evidence.sourceName)}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {sentBadge && (
                  <span className={`rounded-[8px] border px-1.5 py-0.5 text-[12px] font-semibold ${sentBadge.cls}`}>
                    {sentBadge.text}
                  </span>
                )}
                {evidence.publishedAt && (
                  <span className="inline-flex items-center gap-1 text-[12px] tabular-nums text-ink-subtle">
                    <Calendar className="h-2.5 w-2.5" />
                    {evidence.publishedAt}
                  </span>
                )}
              </div>
            </div>

            {evidence.title && (
              <p className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug text-ink">
                {evidence.title}
              </p>
            )}

            {evidence.thumbnailUrl && (
              <div className="mt-2 overflow-hidden rounded-[8px] border border-line bg-surface">
                <img
                  src={evidence.thumbnailUrl}
                  alt={evidence.title || "근거 이미지"}
                  className="h-28 w-full object-cover"
                />
              </div>
            )}

            {evidence.quote && (
              <div className="mt-2 flex gap-2.5 rounded-[8px] bg-surface px-3 py-2.5">
                <p className="min-w-0 text-[14px] leading-[21px] text-ink">{evidence.quote}</p>
              </div>
            )}

            {evidence.fullContent && evidence.fullContent !== evidence.quote && (
              <p className="mt-2 line-clamp-4 text-[14px] leading-relaxed text-ink-muted">
                {evidence.fullContent}
              </p>
            )}

            {(evidence.sourceUrl || (evidence.factId && onSelectFact)) && (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2">
                {evidence.sourceUrl ? (
                  <a
                    href={evidence.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[14px] font-semibold text-emphasis hover:underline"
                  >
                    원문 링크 열기
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span />
                )}
                {evidence.factId && onSelectFact && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectFact(evidence.factId!);
                    }}
                    className="rounded-[8px] border border-line bg-surface px-2 py-0.5 text-[12px] font-semibold text-ink hover:bg-line"
                  >
                    근거 원문 보기
                  </button>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
