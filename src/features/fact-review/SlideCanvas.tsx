"use client";

import React, { useContext, useEffect, useRef, useState } from "react";
import { ExternalLink, PlayCircle } from "lucide-react";
import {
  type HeatmapCell,
  DataLabSosBarChart,
  DataLabTrendChart,
  DecouplingDualChart,
  HorizontalDataBarChart,
  MarketSizeSeriesChart,
  MarketingHeatmapChart,
  PositioningMap2x2Chart,
  PressBrandCompareChart,
  PressBrandTopicStackedChart,
  PressMonthlyChart,
  PriceDiscountChart,
  VocSentimentChart,
} from "@/components/visuals/FactbookCharts";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CHANNEL_META, ChannelGlyph, normalizeChannelKey } from "@/components/ui/ChannelBadge";
import {
  EvidenceHoverWrap,
  findEvidenceForText,
} from "@/features/fact-review/EvidencePopover";
import type { DiffPreviewMode } from "@/features/fact-review/slideDiff";
import type {
  ElementStyleOverride,
  SelectedSlot,
  SlideStyleMap,
} from "@/features/fact-review/SlideFormatToolbar";
import { resolveMediaUrl } from "@/lib/api";
import {
  AWARD_CASE_ITEMS,
  AWARD_NO_PUBLIC_DATA,
  SECTION_LABELS,
  SECTION_ORDER,
  type ProjectBundle,
  type SlideDraft,
  type SlideReviewStatus,
  type SnsTopPost,
  type SlideVisualAsset,
} from "@/lib/types";

// SNS 캡션의 보이지 않는 공백 문자(점자 공백 U+2800·한글 채움 문자·폭 없는 공백)를 지워
// 문장이 들여쓴 것처럼 보이지 않게 한다
const cleanSnsText = (text: string): string =>
  stripMiddleDots(text.replace(/[\u2800\u3164\u115F\u1160\u200B\uFEFF]/g, "").trim());

/** 장표 문구에서 가운뎃점(·, ㆍ, ‧, ・)을 자연스러운 한국어 구분(쉼표·괄호·대시)으로 치환 (URL 보존). */
export function stripMiddleDots(text: string): string {
  if (!text || !/[\u00b7\u318d\u2027\u30fb]/.test(text)) return text;
  const trimmed = text.trim();
  if (/^https?:\/\//i.test(trimmed)) return text;
  return text
    .replace(/(\d+점)\s*[\u00b7\u318d\u2027\u30fb]+\s*([가-힣]+)/g, "$1 ($2)")
    .replace(/(PART\s*\d+|표지)\s*[\u00b7\u318d\u2027\u30fb]+\s*/g, "$1 — ")
    .replace(/^\s*[\u00b7\u318d\u2027\u30fb]+\s*|\s*[\u00b7\u318d\u2027\u30fb]+\s*$/g, "")
    .replace(/\s*[\u00b7\u318d\u2027\u30fb]+\s*/g, ", ")
    .replace(/,\s*,+/g, ", ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// 조회수가 없는 게시물(인스타그램 사진)도 "조회 -" 칸을 두어 줄마다 지표 모양을 맞추고,
// 지표 사이 가운뎃점(·) 대신 넓은 공백(em space)으로 띄운다
const normalizeSnsMetric = (text: string): string => {
  const parts = text
    .split(/\s*[·/]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 0 && parts[0].startsWith("좋아요")) parts.unshift("조회 -");
  return parts.join("\u2003");
};

function splitSnsAnnotation(asset: SlideVisualAsset): { summary: string; whyTrending: string } {
  const meta = (asset.metadata ?? {}) as Record<string, unknown>;
  const rawAnn = String(asset.annotation_text ?? "");
  let summary = cleanSnsText(typeof meta.content_summary === "string" ? meta.content_summary : "");
  let whyTrending = cleanSnsText(typeof meta.why_trending === "string" ? meta.why_trending : "");
  if (!summary && rawAnn.includes("흥행 요인:")) {
    const [head, tail] = rawAnn.split("흥행 요인:", 2);
    summary = cleanSnsText(head ?? "");
    if (!whyTrending) whyTrending = cleanSnsText(tail ?? "");
  }
  if (!summary) {
    summary = cleanSnsText(rawAnn);
  }
  if (!whyTrending) {
    const cap = cleanSnsText(String(asset.caption ?? ""));
    const collab = Boolean(meta.is_collab);
    if (cap && cap !== "-") {
      if (/조회/.test(cap) && collab) {
        whyTrending = "크리에이터 협업 기반 초기 도달 확장";
      } else if (/댓글\s*[1-9]/.test(cap) && /좋아요/.test(cap)) {
        whyTrending = "좋아요, 댓글 동반 확산형 콘텐츠";
      } else if (/조회\s*[1-9]/.test(cap)) {
        whyTrending = "높은 조회수 중심 탐색 노출 우위";
      } else {
        whyTrending = collab ? "외부 크리에이터 협업 기반 반응 확보" : "핵심 타겟 호응형 소재 구성";
      }
    }
  }
  return { summary, whyTrending };
}

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

const HOLLOW_MARKERS = new Set(["", "-", "확인 못 함", "미확인", "n/a", "none", "null"]);

/** 제품 스펙 칸('A / B / C')을 최대 3개 포인트로 나눈다 (BE split_spec_points 와 같은 규칙). */
function splitSpecPoints(text: string): string[] {
  return text
    .split(/\s+\/\s+|\n|;|\s\|\s/)
    .map((p) => p.trim().replace(/^[·\-•\s]+|[·\-•\s]+$/g, ""))
    .filter((p) => p && !HOLLOW_MARKERS.has(p.toLowerCase()))
    .slice(0, 3);
}

type ShowcaseReview = { text?: string; tone?: string; kind?: string; source_name?: string; source_url?: string | null };
type ShowcaseItem = { name?: string; row?: number; local_path?: string | null; image_source_url?: string | null; reviews?: ShowcaseReview[] };

/** PRODUCT_SHOWCASE 항목을 제품명(공백 무시)으로 찾고, 없으면 같은 행 번호로 찾는다 (BE showcase_item_for_row 와 같은 규칙). */
function showcaseItemForRow(items: ShowcaseItem[], name: string, rowIdx: number): ShowcaseItem | undefined {
  const key = name.replace(/\s+/g, "").toLowerCase();
  return (
    (key ? items.find((it) => String(it.name ?? "").replace(/\s+/g, "").toLowerCase() === key) : undefined) ??
    items.find((it) => it.row === rowIdx)
  );
}

export interface SlideDiffContextValue {
  mode: DiffPreviewMode;
  changedSlotKeys: Set<string>;
  beforeBySlot: Record<string, string>;
  recentlyAppliedSlots?: Set<string>;
}

export const SlideDiffContext = React.createContext<SlideDiffContextValue | null>(
  null
);

function EditableText({
  value,
  slotKey,
  label,
  defaultFontSize,
  isEditMode,
  selectedSlotKey,
  styleOverride,
  onSelectSlot,
  onCommit,
  onEditingChange,
  singleLine = false,
  className = "",
  as: Tag = "span",
}: {
  value: string;
  slotKey: string;
  label: string;
  defaultFontSize: number;
  isEditMode?: boolean;
  selectedSlotKey?: string | null;
  styleOverride?: ElementStyleOverride;
  onSelectSlot?: (slot: SelectedSlot | null) => void;
  onCommit?: (nextValue: string) => void;
  onEditingChange?: (editing: boolean) => void;
  singleLine?: boolean;
  className?: string;
  as?: "span" | "p" | "h1" | "h2" | "h3" | "div";
}) {
  const ref = useRef<HTMLElement | null>(null);
  const focusedRef = useRef(false);
  const diffCtx = useContext(SlideDiffContext);

  const displayValue = stripMiddleDots(value);
  const isDiffChanged = Boolean(diffCtx?.changedSlotKeys.has(slotKey));
  const isRecentlyApplied = Boolean(
    !isDiffChanged && diffCtx?.recentlyAppliedSlots?.has(slotKey)
  );

  useEffect(() => {
    const el = ref.current;
    if (el && !focusedRef.current && el.textContent !== displayValue) {
      el.textContent = displayValue;
    }
  }, [displayValue]);

  const inlineStyle: React.CSSProperties = {
    ...(styleOverride?.fontSize ? { fontSize: `${styleOverride.fontSize}px` } : {}),
    ...(styleOverride?.bold !== undefined
      ? { fontWeight: styleOverride.bold ? 700 : 400 }
      : {}),
    ...(styleOverride?.italic !== undefined
      ? { fontStyle: styleOverride.italic ? "italic" : "normal" }
      : {}),
    ...(styleOverride?.underline !== undefined
      ? { textDecoration: styleOverride.underline ? "underline" : "none" }
      : {}),
    ...(styleOverride?.align ? { textAlign: styleOverride.align } : {}),
    ...(styleOverride?.color ? { color: styleOverride.color } : {}),
    ...(styleOverride?.bgColor
      ? { backgroundColor: styleOverride.bgColor, borderRadius: "4px", paddingInline: "3px" }
      : {}),
  };

  const wrappedClassName = singleLine
    ? className
    : `${className} whitespace-pre-line`.trim();

  const diffRingClass =
    isDiffChanged && diffCtx?.mode === "after"
      ? "rounded-[6px] bg-emphasis-soft/70 ring-1 ring-emphasis/45 ring-offset-2 transition-colors duration-200"
      : isDiffChanged && diffCtx?.mode === "before"
        ? "rounded-[6px] bg-surface ring-1 ring-line ring-offset-2 transition-colors duration-200"
        : "";

  if (!isEditMode) {
    return (
      <Tag style={inlineStyle} className={`${wrappedClassName} ${diffRingClass}`.trim()}>
        {displayValue}
      </Tag>
    );
  }

  const isSelected = selectedSlotKey === slotKey;

  return (
    <Tag
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ref={ref as any}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      style={inlineStyle}
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        onSelectSlot?.({ key: slotKey, label, defaultFontSize });
      }}
      onFocus={() => {
        focusedRef.current = true;
        onEditingChange?.(true);
        onSelectSlot?.({ key: slotKey, label, defaultFontSize });
      }}
      onBlur={() => {
        focusedRef.current = false;
        onEditingChange?.(false);
        const rawText = ref.current?.textContent ?? "";
        const raw = singleLine
          ? rawText.replace(/\r?\n/g, " ").trim()
          : rawText.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n").trim();
        if (!raw) {
          if (ref.current) ref.current.textContent = value;
          return;
        }
        if (raw !== value) {
          onCommit?.(raw);
        }
      }}
      onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          if (ref.current) ref.current.textContent = value;
          focusedRef.current = false;
          onEditingChange?.(false);
          e.currentTarget.blur();
          return;
        }
        if (e.key === "Enter" && (singleLine || e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className={`cursor-text outline-none ${
        isSelected
          ? "rounded-[8px] ring-1 ring-emphasis ring-offset-1"
          : diffRingClass ||
            "hover:rounded-[8px] hover:outline-1 hover:outline-dashed hover:outline-emphasis/45"
      } ${wrappedClassName}`}
    >
      {value}
    </Tag>
  );
}

function getSlideStatusBadge(status: SlideReviewStatus) {
  if (status === "APPROVED") {
    return { tone: "teal" as const, label: "확정" };
  }
  if (status === "COMMENT_APPLIED") {
    return { tone: "indigo" as const, label: "AI 반영" };
  }
  return { tone: "amber" as const, label: "초안" };
}

function formatUrlHost(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "출처 링크";
  }
}

/** 긴 URL 을 '도메인/경로 앞부분…' 으로 줄인 표시용 글자 (BE short_url_label 과 같은 규칙, 링크는 전체 URL). */
function shortUrlLabel(rawUrl: string, maxLen = 46): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return "출처 링크";
  }
  const host = parsed.hostname.replace(/^www\./, "");
  let path = parsed.pathname.replace(/\/+$/, "");
  try {
    path = decodeURIComponent(path);
  } catch {
    /* 잘못된 %-인코딩은 그대로 둔다 */
  }
  const label = host + path;
  if (label.length <= maxLen) return label;
  const segs = path.split("/").filter(Boolean);
  const tail = segs[segs.length - 1] ?? "";
  const room = maxLen - host.length - 3;
  if (room <= 4) return host;
  if (tail && tail.length + 2 <= room) {
    const head = path.slice(0, room - tail.length - 2).replace(/\/+$/, "");
    return head ? `${host}${head}/…/${tail}` : `${host}/…/${tail}`;
  }
  return `${host}${path.slice(0, room)}…`;
}

/** 출처 표기용 이름: 사람이 읽는 출처명(언론사 등)이면 그대로, 채널 키·수집 도구 이름이면 링크 도메인. */
function sourceLinkLabel(name: string | null | undefined, url: string): string {
  const n = (name ?? "").trim();
  if (!n || /^[a-z_]+$/.test(n) || /perplexity|apify|scrapecreators|리서치|팩트북/i.test(n)) {
    return formatUrlHost(url);
  }
  return n;
}

function isHttpUrl(text: string): boolean {
  const t = text.trim();
  return t.startsWith("http://") || t.startsWith("https://");
}

function isNumericTableCol(header: string, rows: string[][], colIdx: number): boolean {
  const h = header.trim();
  if (
    ["가격", "정가", "할인", "점유율", "증감", "비중", "조회", "건수", "수치", "비율"].some((k) =>
      h.includes(k)
    )
  ) {
    return true;
  }
  const vals = rows.map((r) => String(r[colIdx] ?? "").trim()).filter((v) => v && v !== "-");
  if (vals.length === 0) return false;
  const numericHits = vals.filter((v) => /^\s*[+-]?\d[\d.,]*\s*(%|만원|만|억원|억|건|회|명)/.test(v)).length;
  return numericHits >= Math.ceil(vals.length * 0.7);
}

function isEmptyKpiValue(val: string | null | undefined): boolean {
  const trimmed = String(val ?? "").trim();
  if (!trimmed) return true;
  return /^(0건|0\.0%|0%|0개|-|—|N\/A|확인 못 함|수집 없음)$/i.test(trimmed);
}

/** 장표에서 값이 없을 때는 안내 문구 대신 '-' 하나만 보인다 (예전 덱의 "확인 못 함" 등도 포함). */
const EMPTY_CELL_TEXT = /^(확인 못 함|확인못함|데이터 (?:찾지 )?못 ?찾음|데이터 찾지 못함|수집 없음|미확인|N\/A|없음)$/i;
export function displayCellText(text: unknown): string {
  const t = stripMiddleDots(String(text ?? "").trim());
  return !t || t === "—" || EMPTY_CELL_TEXT.test(t) ? "-" : t;
}

function renderFormattedTableCell(text: string, colHeader?: string): React.ReactNode {
  text = displayCellText(text);
  // Price comparison pattern e.g. "59.8만 / 35.9만 (-40%)" or "59.8만 → 35.9만 (-40%)"
  const priceMatch = text.match(
    /^([0-9][0-9.,]*\s*(?:만원|만|원))\s*(?:\/|→|->)\s*([0-9][0-9.,]*\s*(?:만원|만|원))(?:\s*\(([^)]+)\))?$/
  );
  if (priceMatch) {
    const [, listPrice, salePrice, extra] = priceMatch;
    return (
      <span className="inline-flex flex-wrap items-baseline justify-end gap-1.5 tabular-nums">
        <span className="text-[0.88em] text-ink-subtle line-through">{listPrice}</span>
        <span className="text-ink-subtle">→</span>
        <span className="font-semibold text-ink">{salePrice}</span>
        {extra && (
          <span className="font-semibold text-emphasis">({extra})</span>
        )}
      </span>
    );
  }

  // Highlight inline percentages with strict semantic colors:
  // + -> #111111 (green), discount (-) -> #E9501F (orange), non-discount (-) -> #DC2626 (red)
  if (/%/.test(text) && text.length <= 42) {
    const isDiscountContext =
      Boolean(colHeader && colHeader.includes("할인")) || /할인/.test(text);
    const parts = text.split(/(\(?[+-]?\d+(?:\.\d+)?%\)?)/g);
    if (parts.length > 1) {
      return (
        <span className="tabular-nums">
          {parts.map((seg, i) => {
            if (!seg) return null;
            const m = seg.match(/^\(?([+-])?\d+(?:\.\d+)?%\)?$/);
            if (m) {
              const sign = m[1];
              const colorClass =
                sign === "+"
                  ? "text-ink"
                  : sign === "-"
                    ? isDiscountContext
                      ? "text-emphasis"
                      : "text-negative"
                    : isDiscountContext
                      ? "text-emphasis"
                      : "text-ink";
              return (
                <span key={i} className={`font-semibold ${colorClass}`}>
                  {seg}
                </span>
              );
            }
            return <React.Fragment key={i}>{seg}</React.Fragment>;
          })}
        </span>
      );
    }
  }

  return text;
}

function SlideStage({
  children,
  thumbnail = false,
}: {
  children: React.ReactNode;
  thumbnail?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(thumbnail ? 0.15 : 0.75);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth <= 0) return;
      const wScale = clientWidth / LOGICAL_WIDTH;
      const hScale =
        thumbnail
          ? clientHeight > 20
            ? clientHeight / LOGICAL_HEIGHT
            : wScale
          : clientHeight > 80
            ? clientHeight / LOGICAL_HEIGHT
            : wScale;
      const minScale = thumbnail ? 0.08 : 0.28;
      const next = Math.max(minScale, Math.min(wScale, hScale, 1.35));
      setScale(next);
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [thumbnail]);

  return (
    <div
      ref={containerRef}
      className="flex h-full w-full items-center justify-center"
    >
      <div
        data-slide-stage="16x9"
        style={{
          width: `${Math.round(LOGICAL_WIDTH * scale)}px`,
          height: `${Math.round(LOGICAL_HEIGHT * scale)}px`,
        }}
        className={
          thumbnail
            ? "relative shrink-0 overflow-hidden"
            : "relative shrink-0 overflow-hidden rounded-[8px] border border-line"
        }
      >
        <div
          style={{
            width: `${LOGICAL_WIDTH}px`,
            height: `${LOGICAL_HEIGHT}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
          className="break-keep"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function renderChartAsset(asset: SlideVisualAsset, bundle: ProjectBundle) {
  return (
    <div className="flex h-full flex-col justify-between bg-white py-0.5">
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <span className="break-keep text-[15px] font-semibold text-ink">
          {asset.title}
        </span>
        {asset.annotation_text && (
          <span className="shrink-0 text-[13px] font-semibold text-emphasis">
            {asset.annotation_text}
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1">
        <div className="h-full w-full">
          {asset.asset_type === "DATALAB_TREND_CHART" &&
            (() => {
              const dec = asset.metadata?.decoupling as
                | {
                    is_decoupled?: boolean;
                    macro_label: string;
                    macro_growth_pct: number;
                    own_label: string;
                    own_growth_pct: number;
                    gap_pct: number;
                    macro_points: Array<{ period: string; ratio: number }>;
                    own_points: Array<{ period: string; ratio: number }>;
                    headline_hint?: string;
                  }
                | undefined;
              if (
                dec?.is_decoupled &&
                Array.isArray(dec.macro_points) &&
                dec.macro_points.length >= 2 &&
                Array.isArray(dec.own_points) &&
                dec.own_points.length >= 2
              ) {
                return <DecouplingDualChart decoupling={dec} fillHeight />;
              }
              return (
                <DataLabTrendChart
                  seriesList={bundle.datalab}
                  metricType="SEARCH_TREND"
                  fillHeight
                  annotatePeaks={Array.isArray(asset.metadata?.peaks) && (asset.metadata?.peaks as unknown[]).length > 0}
                />
              );
            })()}

          {asset.asset_type === "DATALAB_SOS_BAR" && (
            <DataLabSosBarChart seriesList={bundle.datalab} metricType="ALL" fillHeight />
          )}

          {asset.asset_type === "HORIZONTAL_BAR_CHART" && (
            <HorizontalDataBarChart
              items={
                (asset.metadata?.items as Array<{
                  label: string;
                  value: number;
                  highlight?: boolean;
                }>) ?? []
              }
              unit={String(asset.metadata?.unit ?? "")}
              fillHeight
            />
          )}

          {asset.asset_type === "PRICE_DISCOUNT_BAR" && (
            <PriceDiscountChart
              items={
                (asset.metadata?.items as Array<{
                  label: string;
                  list_price: number;
                  sale_price: number;
                  discount_pct?: number;
                }>) ?? []
              }
              unit={String(asset.metadata?.unit ?? "만원")}
              fillHeight
            />
          )}

          {asset.asset_type === "PRESS_MONTHLY_BAR" && (
            <PressMonthlyChart
              items={
                (asset.metadata?.items as Array<{
                  label: string;
                  value: number;
                  highlight?: boolean;
                }>) ?? []
              }
              fillHeight
            />
          )}

          {asset.asset_type === "PRESS_BRAND_TOPIC_STACKED" && (
            <PressBrandTopicStackedChart
              rows={
                (asset.metadata?.rows as Array<{ brand: string; counts: number[]; is_own?: boolean }>) ?? []
              }
              topics={(asset.metadata?.topics as string[]) ?? []}
              fillHeight
            />
          )}

          {asset.asset_type === "MARKET_SIZE_SERIES" && (
            <MarketSizeSeriesChart
              items={(asset.metadata?.items as Array<{ label: string; value: number; highlight?: boolean }>) ?? []}
              unit={String(asset.metadata?.unit ?? "")}
              fillHeight
            />
          )}

          {asset.asset_type === "PRESS_BRAND_BAR" && (
            <PressBrandCompareChart
              items={
                (asset.metadata?.items as Array<{
                  label: string;
                  value: number;
                  highlight?: boolean;
                }>) ?? []
              }
              fillHeight
            />
          )}

          {asset.asset_type === "MARKETING_HEATMAP" && (
            <MarketingHeatmapChart
              brands={(asset.metadata?.brands as string[]) ?? []}
              rows={(asset.metadata?.rows as Array<{ axis: string; scores: HeatmapCell[] }>) ?? []}
              fillHeight
              wrapCell={(axis, cell, node) => {
                const ev = cell?.evidence?.[0];
                if (!cell?.note && !ev) return node;
                // 크리에이티브 5기준 히트맵: 평균 점수와 최고 평가 게시물의 근거를 보여 준다
                const isCreative = asset.metadata?.kind === "CREATIVE_5";
                return (
                  <EvidenceHoverWrap
                    evidence={{
                      title:
                        isCreative && cell.avg != null
                          ? `${cell.brand} / ${axis} (평균 ${cell.avg.toFixed(1)}점 · ${cell.evidence_count ?? 0}건)`
                          : `${cell.brand} / ${axis} (${cell.score}점)`,
                      quote: cell.note || (isCreative ? ev?.quote : undefined) || undefined,
                      fullContent: (cell.evidence ?? [])
                        .map((e) => e.title)
                        .filter(Boolean)
                        .join("\n"),
                      sourceName: ev?.title,
                      channel: ev?.channel,
                      sourceUrl: ev?.source_url ?? null,
                    }}
                  >
                    {node}
                  </EvidenceHoverWrap>
                );
              }}
            />
          )}

          {asset.asset_type === "CONSUMER_KBF_CHART" && (
            <VocSentimentChart
              positive={Number(asset.metadata?.positive ?? 60)}
              negative={Number(asset.metadata?.negative ?? 22)}
              neutral={Number(asset.metadata?.neutral ?? 18)}
              channels={
                (asset.metadata?.channels as Array<{ label: string; value: number; share_pct?: number }>) ?? []
              }
              fillHeight
            />
          )}

          {asset.asset_type === "POSITIONING_MAP_2X2" && (
            <PositioningMap2x2Chart series={bundle.datalab} fillHeight />
          )}

          {asset.asset_type === "SENTIMENT_STACKED_BAR" && (
            <VocSentimentChart
              brands={
                (asset.metadata?.brands as Array<{
                  brand: string;
                  positive: number;
                  neutral: number;
                  negative: number;
                  is_own?: boolean;
                }>) ?? []
              }
              fillHeight
            />
          )}

          {asset.asset_type === "HASHTAG_3WAY_COMPARISON" &&
            (() => {
              const h3 = (asset.metadata?.hashtag_3way ?? {}) as {
                own_tags?: Array<{ tag: string; count: number; share_pct: number }>;
                competitor_tags?: Array<{ tag: string; count: number; share_pct: number }>;
                behavior_trend_tags?: Array<{ tag: string; count: number; share_pct: number }>;
                owned_format_alignment_pct?: number;
                format_gap_diagnosis?: string;
              };
              const cols = [
                {
                  title: "자사 브랜드 태그",
                  tags: h3.own_tags ?? [],
                  accent: "text-emphasis border-emphasis",
                },
                {
                  title: "경쟁사 태그",
                  tags: h3.competitor_tags ?? [],
                  accent: "text-ink border-ink",
                },
                {
                  title: "소비자 행동, 포맷 트렌드 태그",
                  tags: h3.behavior_trend_tags ?? [],
                  accent: "text-ink border-ink",
                },
              ];
              return (
                <div className="flex h-full flex-col justify-between gap-2.5">
                  <div className="grid min-h-0 flex-1 grid-cols-3 gap-x-6">
                    {cols.map((col, idx) => (
                      <div
                        key={idx}
                        className="flex min-h-0 flex-col"
                      >
                        <div className={`shrink-0 border-t pt-2.5 pb-3 text-[16px] font-semibold ${col.accent}`}>
                          {col.title}
                        </div>
                        <div
                          className="grid min-h-0 flex-1"
                          style={{
                            // 세 열이 같은 행 수로 나눠 행 구분선이 같은 높이에 온다
                            gridTemplateRows: `repeat(${Math.max(1, ...cols.map((c) => Math.min(c.tags.length, 6)))}, minmax(0, 1fr))`,
                          }}
                        >
                          {col.tags.length === 0 ? (
                            <p className="border-t border-line pt-2.5 text-[17px] text-ink-subtle">-</p>
                          ) : (
                            col.tags.slice(0, 6).map((t, tIdx) => (
                              <div
                                key={t.tag}
                                className="flex min-h-0 items-center justify-between gap-2 border-t border-line text-[15px]"
                              >
                                <span
                                  className={`break-keep font-semibold ${
                                    tIdx === 0 ? "text-ink" : "text-ink-muted"
                                  }`}
                                >
                                  {t.tag}
                                </span>
                                <span className="shrink-0 tabular-nums text-[14px] text-ink-muted">
                                  {t.count}건 ({t.share_pct.toFixed(1)}%)
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 border-y border-line py-2.5 text-[14px]">
                    <span className="shrink-0 font-semibold text-emphasis tabular-nums">
                      자사 채널 포맷 일치율 {(h3.owned_format_alignment_pct ?? 0).toFixed(1)}%
                    </span>
                    <span className="break-keep text-ink">
                      {h3.format_gap_diagnosis || "소비자 행동 트렌드와 자사 콘텐츠 포맷 비교"}
                    </span>
                  </div>
                </div>
              );
            })()}
        </div>
      </div>

      {asset.caption && (
        <p className="mt-1.5 shrink-0 break-keep text-[12px] text-ink-muted">
          {asset.caption}
        </p>
      )}
    </div>
  );
}

export function SlideCanvas({
  slide,
  bundle,
  compact = false,
  thumbnail = false,
  onSelectFact,
  onSelectSlide,
  isEditMode = false,
  selectedSlotKey = null,
  onSelectSlot,
  onPatchSlide,
  styleMap = {},
}: {
  slide: SlideDraft;
  bundle: ProjectBundle;
  compact?: boolean;
  thumbnail?: boolean;
  onSelectFact?: (factId: string) => void;
  onSelectSlide?: (slideId: string) => void;
  isEditMode?: boolean;
  selectedSlotKey?: string | null;
  onSelectSlot?: (slot: SelectedSlot | null) => void;
  onPatchSlide?: (patch: Partial<SlideDraft>) => void;
  styleMap?: SlideStyleMap;
}) {
  const [isActivelyEditing, setIsActivelyEditing] = useState(false);

  // 캔버스 위 모든 텍스트를 파워포인트처럼 바로 고치기 위한 공통 헬퍼
  const editable = (opts: {
    value: string;
    slotKey: string;
    label: string;
    fontSize: number;
    onCommit: (next: string) => void;
    as?: "span" | "p" | "h1" | "h2" | "h3" | "div";
    className?: string;
    singleLine?: boolean;
  }) => (
    <EditableText
      as={opts.as}
      value={opts.value}
      slotKey={opts.slotKey}
      label={opts.label}
      defaultFontSize={opts.fontSize}
      isEditMode={isEditMode}
      selectedSlotKey={selectedSlotKey}
      styleOverride={styleMap[opts.slotKey]}
      onSelectSlot={onSelectSlot}
      onEditingChange={setIsActivelyEditing}
      singleLine={opts.singleLine}
      onCommit={opts.onCommit}
      className={opts.className}
    />
  );

  const commitTableCell = (rIdx: number, col: number, next: string) => {
    if (!slide.table) return;
    const rows = slide.table.rows.map((r, ri) => {
      if (ri !== rIdx) return [...r];
      const copy = [...r];
      while (copy.length <= col) copy.push("");
      copy[col] = next;
      return copy;
    });
    onPatchSlide?.({ table: { headers: slide.table.headers, rows } });
  };

  const commitBullet = (idx: number, next: string) => {
    onPatchSlide?.({
      bullets: slide.bullets.map((b, i) => (i === idx ? { ...b, claim: next } : b)),
    });
  };

  // visual_assets 메타데이터 안의 텍스트(케이스 보드·스크린 주석 등)를 고친다
  const patchAssetMetadata = (
    asset: SlideVisualAsset,
    mutate: (meta: Record<string, unknown>) => Record<string, unknown>
  ) => {
    const idx = slide.visual_assets.indexOf(asset);
    if (idx < 0) return;
    const nextAssets = slide.visual_assets.map((a, i) =>
      i === idx ? { ...a, metadata: mutate({ ...((a.metadata ?? {}) as Record<string, unknown>) }) } : a
    );
    onPatchSlide?.({ visual_assets: nextAssets });
  };

  const patchAsset = (asset: SlideVisualAsset, fields: Partial<SlideVisualAsset>) => {
    const idx = slide.visual_assets.indexOf(asset);
    if (idx < 0) return;
    onPatchSlide?.({
      visual_assets: slide.visual_assets.map((a, i) => (i === idx ? { ...a, ...fields } : a)),
    });
  };

  const replaceAt = <T,>(list: T[] | undefined, idx: number, value: T): T[] =>
    (list ?? []).map((v, i) => (i === idx ? value : v));
  const statusBadge = getSlideStatusBadge(slide.review_status);

  const collabLabel = `${bundle.project.brand_name} 협업`;
  const snsAssets = slide.visual_assets.filter((a) => a.asset_type === "SNS_TOP5_CARD");
  const readingGuideRef = React.useMemo(() => {
    for (const ast of slide.visual_assets) {
      const rg = ast.metadata?.reading_guide;
      if (typeof rg === "string" && rg.trim()) return { asset: ast, text: rg.trim(), inMeta: true };
      if (ast.asset_type === "READING_GUIDE" && ast.caption?.trim())
        return { asset: ast, text: ast.caption.trim(), inMeta: false };
    }
    return null;
  }, [slide.visual_assets]);
  const readingGuide = readingGuideRef?.text ?? null;
  const chartAssets = slide.visual_assets.filter(
    (a) =>
      a.asset_type !== "SNS_TOP5_CARD" &&
      a.asset_type !== "READING_GUIDE" &&
      a.asset_type !== "SLIDE_STYLE" &&
      a.asset_type !== "EVIDENCE_INDEX" &&
      a.asset_type !== "MARKETING_BRAND_EVIDENCE" &&
      a.asset_type !== "TREND_REFERENCE_GALLERY" &&
      a.asset_type !== "TREND_CASE_DETAIL"
  );

  const snsPostsForSlide = React.useMemo(() => {
    if (slide.slide_type === "OWN_INSTAGRAM_TOP5") {
      return bundle.sns_top_posts
        .filter(
          (p) =>
            p.owner_type === "OWN" &&
            p.platform.toUpperCase() === "INSTAGRAM" &&
            p.brand_label !== collabLabel
        )
        .slice(0, 5);
    }
    if (slide.slide_type === "OWN_YOUTUBE_TOP5") {
      return bundle.sns_top_posts
        .filter(
          (p) =>
            p.owner_type === "OWN" &&
            p.platform.toUpperCase() === "YOUTUBE" &&
            p.brand_label !== collabLabel
        )
        .slice(0, 5);
    }
    if (slide.slide_type === "OWN_SNS_TOP5") {
      // 틱톡·X·페이스북은 플랫폼마다 장표가 따로 있다 — 카드에 적힌 플랫폼 게시물만 고른다
      const slidePlatforms = new Set(
        slide.visual_assets
          .filter((a) => a.asset_type === "SNS_TOP5_CARD")
          .map((a) => String(a.metadata?.platform || "").trim().toUpperCase())
          .filter(Boolean)
      );
      return bundle.sns_top_posts
        .filter(
          (p) =>
            p.owner_type === "OWN" &&
            p.brand_label !== collabLabel &&
            (slidePlatforms.size === 0 || slidePlatforms.has(p.platform.toUpperCase()))
        )
        .slice(0, 5);
    }
    if (slide.slide_type === "OWN_CREATOR_COLLABS") {
      return bundle.sns_top_posts
        .filter(
          (p) =>
            p.owner_type === "OWN" &&
            (p.is_creator_collab || p.brand_label === collabLabel)
        )
        .slice(0, 5);
    }
    if (slide.slide_type === "COMPETITOR_SNS_TOP5") {
      const slideBrands = new Set(
        slide.visual_assets
          .filter((a) => a.asset_type === "SNS_TOP5_CARD")
          .map((a) => String(a.metadata?.brand_label || "").trim())
          .filter(Boolean)
      );
      return bundle.sns_top_posts
        .filter(
          (p) =>
            p.owner_type === "COMPETITOR" &&
            p.brand_label !== collabLabel &&
            (slideBrands.size === 0 || slideBrands.has(p.brand_label))
        )
        .slice(0, 5);
    }
    if (
      slide.slide_type === "OWN_SNS_BREAKOUT" ||
      slide.slide_type === "COMPETITOR_SNS_BREAKOUT" ||
      slide.slide_type === "KEYWORD_SNS_TRENDS"
    ) {
      // 급성장·키워드 발굴 장표는 여러 브랜드·검색어·플랫폼이 섞여 있다 — 카드마다 게시물 주소로 찾는다
      const pool = [
        ...(bundle.sns_keyword_posts ?? []),
        ...(bundle.sns_breakout_posts ?? []),
        ...bundle.sns_top_posts,
      ];
      return slide.visual_assets
        .filter((a) => a.asset_type === "SNS_TOP5_CARD")
        .map((a) => {
          const url = String(a.metadata?.post_url || "").trim();
          return url ? pool.find((p) => p.post_url === url) : undefined;
        }) as (SnsTopPost | undefined)[];
    }
    return [];
  }, [
    bundle.sns_top_posts,
    bundle.sns_breakout_posts,
    bundle.sns_keyword_posts,
    collabLabel,
    slide.slide_type,
    slide.visual_assets,
  ]);

  const isCover = slide.slide_type === "COVER";
  const isDivider = slide.slide_type === "SECTION_DIVIDER";
  const isIndex = slide.slide_type === "INDEX";

  // Compact OverviewGrid thumbnail variants (already 16:9)
  if (compact) {
    if (isCover) {
      return (
        <div className="relative flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border border-ink bg-ink p-4 text-left text-white">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-[8px] bg-emphasis px-2 py-0.5 text-[11px] font-semibold text-white">
                COVER | 표지
              </span>
              <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
            </div>
            <h4 className="line-clamp-2 text-[14px] font-semibold leading-snug text-white">
              {slide.title}
            </h4>
            <p className="line-clamp-1 text-[12px] text-line">{slide.headcopy}</p>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-1.5 text-[11px] text-ink-subtle tabular-nums">
            <span>{bundle.project.brand_name}</span>
            <span>{bundle.project.period_start} ~ {bundle.project.period_end}</span>
          </div>
        </div>
      );
    }

    if (isIndex) {
      const partRows = slide.table?.rows ?? [];
      return (
        <div className="relative flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border border-line bg-white p-4 text-left">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[18px] font-semibold text-ink">
                목차
              </p>
            </div>
            <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
          </div>
          <div className="space-y-0.5 border-t border-line pt-1.5 text-[11px] text-ink-muted">
            {partRows.slice(0, 4).map((r, i) => (
              <div key={i} className="flex items-center justify-between gap-2 truncate">
                <span className="truncate text-ink">
                  <span className="mr-1.5 tabular-nums font-semibold text-emphasis">
                    {String(i).padStart(2, "0")}
                  </span>
                  {r[1]}
                </span>
                <span className="shrink-0 tabular-nums text-ink-subtle">{r[3]}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (isDivider) {
      return (
        <div className="relative flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border border-ink bg-ink p-4 text-left text-white">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-[8px] bg-emphasis px-2 py-0.5 text-[12px] font-semibold text-white">
                {SECTION_LABELS[slide.section_code]}
              </span>
              <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
            </div>
            <h4 className="line-clamp-2 text-[14px] font-semibold leading-snug text-white">
              {slide.title}
            </h4>
            <p className="line-clamp-2 text-[12px] text-line">
              {slide.headcopy}
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-1.5 text-[12px] text-ink-subtle tabular-nums">
            <span>섹션 구분</span>
            <span>{String(slide.slide_order).padStart(2, "0")}</span>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border bg-white p-3.5 text-left ${
          isIndex ? "border-emphasis-line bg-emphasis-soft" : "border-line"
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-muted">
              {isIndex ? "목차" : SECTION_LABELS[slide.section_code]}
            </span>
            <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
          </div>
          <h4 className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
            {slide.title}
          </h4>
          <p className="line-clamp-2 text-[12px] text-ink-muted">
            {slide.headcopy}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-1.5 text-[12px] text-ink-subtle tabular-nums">
          <span>
            핵심 지표 {slide.kpi_cards.length} / 근거 {slide.bullets.length}
          </span>
          {slide.qc_flag && (
            <span className="font-semibold text-emphasis">{slide.qc_flag}</span>
          )}
        </div>
      </div>
    );
  }

  // Dedicated Dark COVER 16:9 Canvas (1280x720)
  if (isCover) {
    return (
      <SlideStage thumbnail={thumbnail}>
        <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-ink bg-ink px-14 py-12 text-white">

          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-emphasis">
              {bundle.project.industry_category}
            </span>
          </div>

          <div className="my-auto">
            <EditableText
              as="h1"
              value={slide.title}
              slotKey="title"
              label="표지 제목"
              defaultFontSize={46}
              isEditMode={isEditMode}
              selectedSlotKey={selectedSlotKey}
              styleOverride={styleMap.title}
              onSelectSlot={onSelectSlot}
              onEditingChange={setIsActivelyEditing}
              onCommit={(val) => onPatchSlide?.({ title: val })}
              className="max-w-4xl text-[46px] font-semibold leading-[1.18] text-white break-keep"
            />
            <EditableText
              as="p"
              value={slide.headcopy}
              slotKey="headcopy"
              label="표지 부제목"
              defaultFontSize={22}
              isEditMode={isEditMode}
              selectedSlotKey={selectedSlotKey}
              styleOverride={styleMap.headcopy}
              onSelectSlot={onSelectSlot}
              onEditingChange={setIsActivelyEditing}
              onCommit={(val) => onPatchSlide?.({ headcopy: val })}
              className="mt-5 text-[22px] font-semibold text-line break-keep"
            />
            <p className="mt-4 text-[15px] text-ink-subtle tabular-nums">
              조사 기간: {bundle.project.period_start} ~ {bundle.project.period_end}
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-white/15 pt-4 text-[13px] text-ink-subtle">
            <EditableText
              value={slide.footnote ?? "PTKOREA"}
              slotKey="footnote"
              label="하단 출처"
              defaultFontSize={13}
              isEditMode={isEditMode}
              selectedSlotKey={selectedSlotKey}
              styleOverride={styleMap.footnote}
              onSelectSlot={onSelectSlot}
              onEditingChange={setIsActivelyEditing}
              singleLine
              onCommit={(val) => onPatchSlide?.({ footnote: val })}
            />
          </div>
        </div>
      </SlideStage>
    );
  }

  // Dedicated Minimal Swiss Editorial INDEX 16:9 Canvas (1280x720)
  if (isIndex) {
    const rows = slide.table?.rows ?? [];
    const sectionOrderList = SECTION_ORDER;

    return (
      <SlideStage thumbnail={thumbnail}>
        <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-line bg-white px-14 py-11 text-ink">

          <div className="my-auto grid grid-cols-[340px_1fr] items-start gap-12">
            {/* Left Minimal Anchor */}
            <div className="pt-2">
              <h2 className="text-[52px] font-semibold leading-[1.15] text-ink">
                목차
              </h2>
              <p className="mt-5 text-[17px] font-semibold text-ink">
                {bundle.project.brand_name} | {bundle.project.product_name}
              </p>
              {editable({
                as: "p",
                value: slide.headcopy,
                slotKey: "headcopy",
                label: "목차 부제",
                fontSize: 14,
                onCommit: (val) => onPatchSlide?.({ headcopy: val }),
                className: "mt-1.5 text-[14px] text-ink-muted tabular-nums",
              })}
            </div>

            {/* Right Clean Hairline List */}
            <div className="divide-y divide-line border-y border-line">
              {rows.map((row, idx) => {
                const rawPart = String(row[0] ?? `PART ${idx}`);
                const numCode = rawPart.replace("PART ", "").padStart(2, "0");
                const areaLabel = String(row[1] ?? "");
                const countLabel = String(row[2] ?? "");
                const pageLabel = String(row[3] ?? "");
                const targetSec = sectionOrderList[idx];
                const targetSlide =
                  bundle.slides.find(
                    (s) =>
                      s.section_code === targetSec &&
                      s.slide_type !== "COVER" &&
                      s.slide_type !== "INDEX"
                  ) ?? bundle.slides.find((s) => s.section_code === targetSec);

                // 편집 모드·썸네일 모드에서는 버튼 중첩을 막기 위해 div로 그린다
                const isStaticRow = isEditMode || thumbnail;
                const RowTag = isStaticRow ? "div" : "button";
                return (
                  <RowTag
                    key={idx}
                    {...(isStaticRow
                      ? {}
                      : {
                          type: "button" as const,
                          disabled: !targetSlide || !onSelectSlide,
                          onClick: () => targetSlide && onSelectSlide?.(targetSlide.id),
                        })}
                    className={`flex w-full items-center justify-between gap-6 py-5 text-left transition-colors ${
                      targetSlide && onSelectSlide && !isStaticRow
                        ? "hover:bg-surface cursor-pointer px-2 -mx-2 rounded-[8px]"
                        : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-5">
                      <span className="w-9 shrink-0 tabular-nums text-[19px] font-semibold text-ink-muted tabular-nums">
                        {numCode}
                      </span>
                      {editable({
                        value: areaLabel,
                        slotKey: `index.${idx}.area`,
                        label: `목차 ${idx + 1} 파트명`,
                        fontSize: 19,
                        singleLine: true,
                        onCommit: (val) => commitTableCell(idx, 1, val),
                        className: "break-keep text-[19px] font-semibold text-ink",
                      })}
                    </div>
                    <div className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className=" tabular-nums text-[15px] font-semibold text-ink">
                        {pageLabel}
                      </span>
                      {countLabel && (
                        <span className="w-11 text-right text-[13px] text-ink-subtle">
                          {countLabel}
                        </span>
                      )}
                    </div>
                  </RowTag>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-line pt-3 text-[12px] text-ink-muted">
            {editable({
              value:
                slide.footnote ??
                `${bundle.project.brand_name} | ${bundle.project.product_name} (${bundle.project.period_start} ~ ${bundle.project.period_end})`,
              slotKey: "footnote",
              label: "하단 출처",
              fontSize: 12,
              singleLine: true,
              onCommit: (val) => onPatchSlide?.({ footnote: val }),
            })}
            <span className=" tabular-nums">
              {String(slide.slide_order).padStart(2, "0")} / {String(bundle.slides.length).padStart(2, "0")}
            </span>
          </div>
        </div>
      </SlideStage>
    );
  }

  // Dedicated Dark SECTION_DIVIDER 16:9 Canvas (1280x720) — Pure Cover-Style Divider
  if (isDivider) {
    return (
      <SlideStage thumbnail={thumbnail}>
        <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-ink bg-ink px-14 py-12 text-white">

          <div className="flex shrink-0 items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[12px] font-semibold">
              <span className=" tabular-nums text-ink-subtle">
                {String(slide.slide_order).padStart(2, "0")}
              </span>
              <span className="text-ink-muted">|</span>
              <span className="text-line">
                {bundle.project.brand_name} | {bundle.project.product_name}
              </span>
            </div>
            <span className=" tabular-nums text-[12px] text-ink-muted tabular-nums">
              {String(slide.slide_order).padStart(2, "0")} / {String(bundle.slides.length).padStart(2, "0")}
            </span>
          </div>

          <div className="my-auto space-y-4">
            <p className="text-[14px] font-semibold text-emphasis">
              {SECTION_LABELS[slide.section_code]}
            </p>
            <EditableText
              as="h2"
              value={slide.title}
              slotKey="title"
              label="파트 구분 제목"
              defaultFontSize={42}
              isEditMode={isEditMode}
              selectedSlotKey={selectedSlotKey}
              styleOverride={styleMap.title}
              onSelectSlot={onSelectSlot}
              onEditingChange={setIsActivelyEditing}
              onCommit={(val) => onPatchSlide?.({ title: val })}
              className="max-w-4xl text-[42px] font-semibold leading-[1.2] text-white break-keep"
            />
            <EditableText
              as="p"
              value={slide.headcopy}
              slotKey="headcopy"
              label="파트 구분 설명"
              defaultFontSize={19}
              isEditMode={isEditMode}
              selectedSlotKey={selectedSlotKey}
              styleOverride={styleMap.headcopy}
              onSelectSlot={onSelectSlot}
              onEditingChange={setIsActivelyEditing}
              onCommit={(val) => onPatchSlide?.({ headcopy: val })}
              className="max-w-4xl text-[19px] leading-relaxed text-line break-keep"
            />
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-white/15 pt-4 text-[13px] text-ink-subtle">
            <EditableText
              value={slide.footnote ?? "PTKOREA"}
              slotKey="footnote"
              label="하단 출처"
              defaultFontSize={13}
              isEditMode={isEditMode}
              selectedSlotKey={selectedSlotKey}
              styleOverride={styleMap.footnote}
              onSelectSlot={onSelectSlot}
              onEditingChange={setIsActivelyEditing}
              singleLine
              onCommit={(val) => onPatchSlide?.({ footnote: val })}
            />
          </div>
        </div>
      </SlideStage>
    );
  }

  const hasTable = Boolean(slide.table && slide.table.rows.length > 0);
  const hasChart = chartAssets.length > 0;
  const hasSns = snsAssets.length > 0;
  const isAsIsToBe = Boolean(slide.as_is_to_be);
  const isAppendix = slide.slide_type === "APPENDIX_SOURCES";
  const isDataGap = slide.slide_type === "DATA_GAP";
  const isVocQuotes = slide.slide_type === "CONSUMER_VOC_VOICES";
  const isVocKeywords = slide.slide_type === "CONSUMER_VOC_KEYWORDS";
  const isCompDetail = slide.slide_type === "COMPETITOR_DETAIL";
  const isBrandCompare = slide.slide_type === "CONSUMER_BRAND_COMPARE";
  const isHashtag3Way = chartAssets.some((a) => a.asset_type === "HASHTAG_3WAY_COMPARISON");
  const isProductShowcase = slide.slide_type === "OWN_NEW_PRODUCTS" && hasTable;
  const isChannelCards = slide.slide_type === "OWN_CHANNELS" && hasTable;
  const isScenarioCards = slide.slide_type === "CONSUMER_TARGET" && hasTable;
  const rawScreenAsset = !isProductShowcase && slide.slide_type !== "OWN_PRESS_ANALYSIS"
    ? chartAssets.find((a) => a.asset_type === "SCREEN_ANNOTATED")
    : undefined;
  const screenAsset = rawScreenAsset && rawScreenAsset.local_path ? rawScreenAsset : undefined;
  // 실제 컷·실행 포인트·VOC 중 하나라도 있을 때만 케이스 보드를 그린다 (빈 보드·가짜 컷 금지)
  const caseAsset = chartAssets.find((a) => {
    if (a.asset_type !== "CASE_STUDY_BOARD") return false;
    const m = (a.metadata ?? {}) as { frames?: unknown[]; execution_points?: unknown[]; voc_bubbles?: unknown[] };
    return Boolean(m.frames?.length || m.execution_points?.length || m.voc_bubbles?.length);
  });
  const isTableOnlyWithBullets = false;
  const visibleKpiCards = slide.kpi_cards.filter((k) => !isEmptyKpiValue(k.value)).slice(0, 4);

  // UX 1-②: 75% 본문 시각 자료 vs 하단 15% 핵심 발견 3단 띠 고정 (COVER/INDEX/SECTION_DIVIDER/ASIS/SNS/부록 제외)
  // 표·차트·화면 자료가 없으면 본문이 곧 bullet 목록이므로 같은 문장을 하단 띠에 다시 쓰지 않는다.
  const bodyIsBullets =
    !hasSns && !isAsIsToBe && !screenAsset && !caseAsset && !isHashtag3Way && !hasChart && !hasTable;
  const showBottomInsightStrip =
    slide.bullets.length > 0 && !hasSns && !isAsIsToBe && !isAppendix && !isDataGap && !bodyIsBullets;

  const renderTable = (tbl: NonNullable<SlideDraft["table"]>) => {
    let origColIndices = tbl.headers.map((_, idx) => idx);
    let headers = tbl.headers;
    let rows = tbl.rows;
    let dedupedSourceTag: string | null = null;

    if (!isAppendix && headers.length >= 3 && rows.length > 0) {
      const keepIndices = [0];
      for (let colIdx = 1; colIdx < headers.length; colIdx += 1) {
        const missingCount = rows.filter((r) => {
          const v = String(r[colIdx] ?? "").trim();
          return !v || v === "-" || v === "확인 못 함" || v === "N/A";
        }).length;
        if (missingCount / rows.length < 0.8) {
          keepIndices.push(colIdx);
        }
      }
      if (keepIndices.length >= 2 && keepIndices.length < headers.length) {
        origColIndices = keepIndices;
        headers = keepIndices.map((idx) => tbl.headers[idx]);
        rows = rows.map((r) => keepIndices.map((idx) => r[idx] ?? ""));
      }
    }

    if (
      !isAppendix &&
      headers.length >= 3 &&
      ["출처", "출처/근거", "참고 출처"].includes(headers[headers.length - 1]?.trim() ?? "")
    ) {
      const colVals = rows
        .map((r) => String(r[headers.length - 1] ?? "").trim())
        .filter((v) => v && v !== "-");
      const uniq = Array.from(new Set(colVals));
      if (uniq.length <= 1) {
        dedupedSourceTag = uniq[0] ?? null;
        origColIndices = origColIndices.slice(0, -1);
        headers = headers.slice(0, -1);
        rows = rows.map((r) => r.slice(0, -1));
      }
    }

    const largeRows = !isAppendix && rows.length <= 4 && headers.length <= 4;
    const mediumRows = !isAppendix && rows.length <= 6;
    const baseCellFontPx = largeRows ? 17 : mediumRows ? 15.5 : 14;
    const tblTextSize = largeRows
      ? "text-[17px]"
      : mediumRows
        ? "text-[15.5px]"
        : "text-[14px]";
    const thTextSize = largeRows
      ? "text-[15px] py-3"
      : mediumRows
        ? "text-[14px] py-2.5"
        : "text-[13.5px] py-2";
    const tdPad = largeRows
      ? "py-3.5 leading-relaxed whitespace-pre-line"
      : mediumRows
        ? "py-3 leading-snug whitespace-pre-line"
        : "py-2 leading-snug whitespace-pre-line";

    const numericCols = headers.map((h, idx) => isNumericTableCol(h, rows, idx));

    const commitHeader = (origCol: number, nextText: string) => {
      const nextHeaders = [...tbl.headers];
      nextHeaders[origCol] = nextText;
      onPatchSlide?.({ table: { headers: nextHeaders, rows: tbl.rows } });
    };

    const commitCell = (rIdx: number, origCol: number, nextText: string) => {
      const nextRows = tbl.rows.map((r, ri) =>
        ri === rIdx ? r.map((c, ci) => (ci === origCol ? nextText : c)) : [...r]
      );
      onPatchSlide?.({ table: { headers: tbl.headers, rows: nextRows } });
    };

    return (
      <div className="flex h-full flex-col justify-start">
        {dedupedSourceTag && (
          <div className="mb-1.5 flex shrink-0 justify-end">
            <span className="text-[12px] text-ink-muted">
              기준: {dedupedSourceTag}
            </span>
          </div>
        )}
        {/* 한 장에 들어갈 만큼만 행이 온다 (BE slide_pagination 이 넘치는 표를 이어지는 장으로 나눔) — 스크롤 없음 */}
        <div className="border-t border-b border-ink border-b-line bg-white">
          <table className={`w-full text-left ${tblTextSize}`}>
            <thead className="bg-surface text-ink">
              <tr>
                {headers.map((header, idx) => {
                  const origCol = origColIndices[idx] ?? idx;
                  const hKey = `table.h.${origCol}`;
                  return (
                    <th
                      key={idx}
                      className={`whitespace-nowrap border-b border-ink ${isAppendix ? "px-3" : "px-4"} font-semibold ${thTextSize} ${
                        numericCols[idx] ? "text-right" : "text-left"
                      }`}
                    >
                      <EditableText
                        value={header}
                        slotKey={hKey}
                        label={`표 열 제목 (${origCol + 1})`}
                        defaultFontSize={14}
                        isEditMode={isEditMode}
                        selectedSlotKey={selectedSlotKey}
                        styleOverride={styleMap[hKey]}
                        onSelectSlot={onSelectSlot}
                        onEditingChange={setIsActivelyEditing}
                        singleLine
                        onCommit={(val) => commitHeader(origCol, val)}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? "bg-surface" : "bg-white"}>
                  {row.map((cell, cIdx) => {
                    const trimmed = String(cell ?? "").trim();
                    const headerName = headers[cIdx] ?? "";
                    const origCol = origColIndices[cIdx] ?? cIdx;
                    const cKey = `table.c.${rIdx}.${origCol}`;
                    const isPagePillCol = isIndex && headerName.includes("페이지");
                    const isNumCol = numericCols[cIdx] && cIdx > 0;

                    return (
                      <td
                        key={cIdx}
                        className={`break-keep align-middle ${isAppendix ? "px-3" : "px-4"} ${tdPad} ${
                          isNumCol ? "text-right tabular-nums " : ""
                        }${
                          cIdx === 0
                            ? `${trimmed.length <= 18 ? "whitespace-nowrap " : ""}font-semibold text-ink`
                            : "text-ink"
                        }`}
                      >
                        {/* URL 칸은 편집 모드에서도 줄인 링크로 보인다 (긴 원문 URL 이 장 밖으로 넘치지 않게) */}
                        {isHttpUrl(trimmed) ? (
                          isAppendix ? (
                            <a
                              href={trimmed}
                              target="_blank"
                              rel="noreferrer"
                              title={trimmed}
                              className="break-all font-semibold text-emphasis underline decoration-emphasis/40 underline-offset-2 hover:text-ink"
                            >
                              {shortUrlLabel(trimmed)} ↗
                            </a>
                          ) : (
                            <span className="whitespace-nowrap text-ink-muted">
                              {formatUrlHost(trimmed)}
                            </span>
                          )
                        ) : isPagePillCol && !isEditMode ? (
                          <span className="whitespace-nowrap tabular-nums text-[13px] font-semibold text-emphasis">
                            {trimmed}
                          </span>
                        ) : isEditMode ? (
                          <EditableText
                            value={trimmed}
                            slotKey={cKey}
                            label={`표 셀 (${rIdx + 1}행 ${origCol + 1}열)`}
                            defaultFontSize={baseCellFontPx}
                            isEditMode={isEditMode}
                            selectedSlotKey={selectedSlotKey}
                            styleOverride={styleMap[cKey]}
                            onSelectSlot={onSelectSlot}
                            onEditingChange={setIsActivelyEditing}
                            onCommit={(val) => commitCell(rIdx, origCol, val)}
                            className="inline-block min-w-[24px]"
                          />
                        ) : cIdx > 0 ? (
                          renderFormattedTableCell(trimmed, headerName)
                        ) : (
                          trimmed
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderBulletCard = (
    bullet: SlideDraft["bullets"][number],
    idx: number,
    sizeMode: "compact" | "panel" | "full" = "panel"
  ) => {
    const lineHCls =
      sizeMode === "full"
        ? "h-[28px]"
        : sizeMode === "panel"
          ? "h-[24px]"
          : "h-[20px]";
    const numCls =
      sizeMode === "full"
        ? "text-[20px]"
        : sizeMode === "panel"
          ? "text-[16px]"
          : "text-[14px]";
    const claimCls =
      sizeMode === "full"
        ? "text-[20px] leading-[28px]"
        : sizeMode === "panel"
          ? "text-[16px] leading-[24px]"
          : "text-[14px] leading-[20px]";
    const quoteCls =
      sizeMode === "full"
        ? "text-[15px] leading-relaxed"
        : sizeMode === "panel"
          ? "text-[13.5px] leading-snug"
          : "text-[12.5px] leading-snug";
    const padCls =
      sizeMode === "full" ? "py-4" : sizeMode === "panel" ? "py-3" : "py-1";

    return (
      <div
        key={idx}
        className={`flex flex-col justify-center border-b border-line last:border-b-0 ${padCls}`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`flex shrink-0 items-center tabular-nums font-semibold text-ink-muted tabular-nums ${lineHCls} ${numCls}`}
          >
            {String(idx + 1).padStart(2, "0")}
          </span>
          <div className="min-w-0 space-y-1">
            {editable({
              as: "p",
              value: bullet.claim,
              slotKey: `bullet.${idx}.claim`,
              label: `핵심 발견 ${idx + 1}`,
              fontSize: sizeMode === "full" ? 20 : sizeMode === "panel" ? 16 : 14,
              onCommit: (val) => commitBullet(idx, val),
              className: `break-keep font-semibold text-ink ${claimCls}`,
            })}
            {bullet.evidence_quote &&
              !bullet.claim.includes(bullet.evidence_quote) && (
                <p className={`break-keep text-ink-muted ${quoteCls}`}>
                  {bullet.evidence_quote}
                </p>
              )}
          </div>
        </div>
      </div>
    );
  };

  // Main 16:9 (1280 x 720) Horizontal Slide Frame
  return (
    <SlideStage thumbnail={thumbnail}>
      <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-line bg-white px-7 py-4">

        {/* Top Slide Header — 3-Second Rule Visual Hierarchy (Breadcrumb small -> Action Title HERO) */}
        <div className="shrink-0 space-y-1 border-b border-line pb-2.5">
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-semibold text-ink-muted">
                {isIndex ? "00. 목차" : SECTION_LABELS[slide.section_code]}
              </span>
              {slide.slide_type === "COMPETITOR_MARKETING_BRAND_DETAIL" && (() => {
                const evMeta = slide.visual_assets.find(
                  (a) => a.asset_type === "MARKETING_BRAND_EVIDENCE"
                )?.metadata;
                const brandName = typeof evMeta?.brand === "string" ? evMeta.brand.trim() : "";
                if (!brandName) return null;
                const isOwnBrand = Boolean(evMeta?.is_own);
                return (
                  <>
                    <span className="text-ink-subtle">/</span>
                    <span
                      className={`shrink-0 font-semibold ${
                        isOwnBrand ? "text-emphasis" : "text-ink"
                      }`}
                    >
                      {isOwnBrand ? "자사" : "경쟁사"} {brandName}
                    </span>
                  </>
                );
              })()}
              {(slide.slide_type === "TREND_BENCHMARK_CASE_DETAIL" || slide.slide_type === "AWARD_CASE_DETAIL") && (() => {
                const caseMeta = slide.visual_assets.find(
                  (a) => a.asset_type === "TREND_CASE_DETAIL"
                )?.metadata;
                const brandName = typeof caseMeta?.brand_name === "string" ? caseMeta.brand_name.trim() : "";
                const areaName = typeof caseMeta?.area === "string" ? caseMeta.area.trim() : "";
                if (!brandName) return null;
                return (
                  <>
                    <span className="text-ink-subtle">/</span>
                    <span className="shrink-0 font-semibold text-emphasis">
                      {areaName ? `${brandName} (${areaName})` : brandName}
                    </span>
                  </>
                );
              })()}
            </div>
            <span className="shrink-0 tabular-nums font-semibold text-ink-subtle tabular-nums">
              {String(slide.slide_order).padStart(2, "0")} / {String(bundle.slides.length).padStart(2, "0")}
            </span>
          </div>

          <EditableText
            as="h2"
            value={slide.headcopy}
            slotKey="headcopy"
            label="메인 헤드카피"
            defaultFontSize={slide.headcopy.length <= 44 ? 26 : slide.headcopy.length <= 68 ? 23 : 20}
            isEditMode={isEditMode}
            selectedSlotKey={selectedSlotKey}
            styleOverride={styleMap.headcopy}
            onSelectSlot={onSelectSlot}
            onEditingChange={setIsActivelyEditing}
            onCommit={(val) => onPatchSlide?.({ headcopy: val })}
            className={`break-keep font-semibold text-ink ${
              slide.headcopy.length <= 44
                ? "text-[26px] leading-[1.24]"
                : slide.headcopy.length <= 68
                  ? "text-[23px] leading-[1.26]"
                  : "text-[20px] leading-[1.28]"
            }`}
          />
        </div>

        {/* Optional Minimalist KPI Strip on Light Surface */}
        {visibleKpiCards.length > 0 && !hasSns && (
          <div
            className={`mt-2.5 grid shrink-0 gap-5 ${
              visibleKpiCards.length === 1
                ? "grid-cols-1"
                : visibleKpiCards.length === 2
                  ? "grid-cols-2"
                  : visibleKpiCards.length === 3
                    ? "grid-cols-3"
                    : "grid-cols-4"
            }`}
          >
            {visibleKpiCards.map((kpi, idx) => {
              const origKpiIdx = slide.kpi_cards.indexOf(kpi);
              const kIdx = origKpiIdx >= 0 ? origKpiIdx : idx;
              const kpiEv = findEvidenceForText(
                `${kpi.label} ${kpi.value} ${kpi.delta ?? ""}`,
                slide,
                bundle
              );
              return (
                <EvidenceHoverWrap
                  key={`${kpi.label}-${idx}`}
                  evidence={kpiEv}
                  disabled={isActivelyEditing}
                  onSelectFact={onSelectFact}
                  className={`border-t pt-2 ${
                    idx === 0 ? "border-emphasis" : "border-ink"
                  }`}
                >
                  <EditableText
                    as="p"
                    value={kpi.label}
                    slotKey={`kpi.${kIdx}.label`}
                    label={`핵심 지표 ${kIdx + 1} 이름`}
                    defaultFontSize={14}
                    isEditMode={isEditMode}
                    selectedSlotKey={selectedSlotKey}
                    styleOverride={styleMap[`kpi.${kIdx}.label`]}
                    onSelectSlot={onSelectSlot}
                    onEditingChange={setIsActivelyEditing}
                    singleLine
                    onCommit={(val) => {
                      const next = slide.kpi_cards.map((k, i) =>
                        i === kIdx ? { ...k, label: val } : k
                      );
                      onPatchSlide?.({ kpi_cards: next });
                    }}
                    className="break-keep text-[14px] font-semibold text-ink-muted"
                  />
                  <div className="mt-0.5 flex items-baseline gap-2.5">
                    <EditableText
                      value={kpi.value}
                      slotKey={`kpi.${kIdx}.value`}
                      label={`핵심 지표 ${kIdx + 1} 수치`}
                      defaultFontSize={32}
                      isEditMode={isEditMode}
                      selectedSlotKey={selectedSlotKey}
                      styleOverride={styleMap[`kpi.${kIdx}.value`]}
                      onSelectSlot={onSelectSlot}
                      onEditingChange={setIsActivelyEditing}
                      singleLine
                      onCommit={(val) => {
                        const next = slide.kpi_cards.map((k, i) =>
                          i === kIdx ? { ...k, value: val } : k
                        );
                        onPatchSlide?.({ kpi_cards: next });
                      }}
                      className={`whitespace-nowrap text-[32px] font-semibold leading-tight tabular-nums ${
                        idx === 0 ? "text-emphasis" : "text-ink"
                      }`}
                    />
                    {kpi.delta && (
                      <EditableText
                        value={kpi.delta}
                        slotKey={`kpi.${kIdx}.delta`}
                        label={`핵심 지표 ${kIdx + 1} 보조`}
                        defaultFontSize={14}
                        isEditMode={isEditMode}
                        selectedSlotKey={selectedSlotKey}
                        styleOverride={styleMap[`kpi.${kIdx}.delta`]}
                        onSelectSlot={onSelectSlot}
                        onEditingChange={setIsActivelyEditing}
                        singleLine
                        onCommit={(val) => {
                          const next = slide.kpi_cards.map((k, i) =>
                            i === kIdx ? { ...k, delta: val } : k
                          );
                          onPatchSlide?.({ kpi_cards: next });
                        }}
                        className={`break-keep text-[13px] font-semibold tabular-nums ${
                          kpi.delta.startsWith("-") ? "text-negative" : "text-ink"
                        }`}
                      />
                    )}
                  </div>
                  {kpi.source_url && isHttpUrl(kpi.source_url) ? (
                    <a
                      href={kpi.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title={`원문 열기: ${kpi.source_url}`}
                      className="block break-keep text-[12px] text-ink-subtle underline decoration-line underline-offset-2 hover:text-ink"
                    >
                      {kpi.basis || kpi.source_name || shortUrlLabel(kpi.source_url)} ↗
                    </a>
                  ) : (
                    kpi.basis && (
                      <p className="break-keep text-[12px] text-ink-subtle">{kpi.basis}</p>
                    )
                  )}
                </EvidenceHoverWrap>
              );
            })}
          </div>
        )}

        {/* UX 1-④: '읽는 법(How to Read)' Guide Strip */}
        {readingGuide && !hasSns && !isAsIsToBe && (
          <div className="mt-2 flex shrink-0 items-center gap-2 border-t border-line pt-1.5 text-[12px]">
            <span className="shrink-0 font-semibold text-ink-muted">읽는 법</span>
            <span className="text-line">|</span>
            {editable({
              value: readingGuide,
              slotKey: "reading_guide",
              label: "읽는 법",
              fontSize: 12.5,
              singleLine: true,
              onCommit: (val) => {
                if (!readingGuideRef) return;
                if (readingGuideRef.inMeta) {
                  patchAssetMetadata(readingGuideRef.asset, (m) => ({ ...m, reading_guide: val }));
                } else {
                  patchAsset(readingGuideRef.asset, { caption: val });
                }
              },
              className: "break-keep text-ink-muted",
            })}
          </div>
        )}

        {/* Middle Main Body Band (Maximized Vertical Fill) */}
        <div className="my-2.5 min-h-0 flex-1 overflow-hidden">
          {hasSns ? (
            <div className="flex h-full flex-col justify-between gap-3">
              {/* Top Hero Insights for SNS TOP 5 (Why viral + common pattern) */}
              {slide.bullets.length > 0 && (
                <div className="grid shrink-0 grid-cols-3 gap-5 border-b border-line pb-3">
                  {slide.bullets.slice(0, 3).map((b, i) => (
                    <div
                      key={i}
                      className="min-w-0"
                    >
                      <div>
                        {editable({
                          as: "p",
                          value: b.claim,
                          slotKey: `bullet.${i}.claim`,
                          label: `SNS 발견 ${i + 1}`,
                          fontSize: 15,
                          onCommit: (val) => commitBullet(i, val),
                          className: "break-keep text-[15px] font-semibold leading-[21px] text-ink",
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 인기 게시물은 가로 순위 목록 — 행마다 썸네일 · 제목·본문 · 지표 칸의 x 위치가 같다 */}
              <div
                className="grid min-h-0 flex-1 border-b border-line"
                style={{ gridTemplateRows: `repeat(${Math.max(1, Math.min(snsAssets.length, 5))}, minmax(0, 1fr))` }}
              >
                {snsAssets.slice(0, 5).map((asset, idx) => {
                  const matchedPost = snsPostsForSlide[idx];
                  const thumbUrl = asset.local_path
                    ? resolveMediaUrl(bundle.project.id, asset.local_path)
                    : matchedPost?.media_url;
                  return (
                    <div
                      key={`${asset.title}-${idx}`}
                      className={`grid min-h-0 grid-cols-[184px_minmax(0,1fr)_260px] items-center gap-5 py-1.5 ${
                        idx === 0 ? "" : "border-t border-line"
                      }`}
                    >
                      <div className="h-full min-h-0 w-full overflow-hidden">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={asset.title}
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-baseline gap-2 text-[16px] font-semibold">
                          <span className={`break-keep ${idx === 0 ? "text-emphasis" : "text-ink"}`}>
                            {editable({
                              value: asset.title,
                              slotKey: `sns.${idx}.title`,
                              label: `SNS ${idx + 1} 제목`,
                              fontSize: 16,
                              singleLine: true,
                              onCommit: (val) => patchAsset(asset, { title: val }),
                            })}
                          </span>
                          {Boolean(asset.metadata?.is_collab) && (
                            <span className="shrink-0 text-[13px] font-semibold text-ink-muted">협업</span>
                          )}
                          {asset.metadata?.outside_cumulative_top === true && (
                            <span className="shrink-0 text-[13px] font-semibold text-emphasis">누적 TOP 5 밖</span>
                          )}
                          {asset.metadata?.rank_kind === "KEYWORD" && (
                            <span className="shrink-0 text-[13px] font-semibold text-ink-muted">공식 계정 밖</span>
                          )}
                        </p>
                        {(() => {
                          const { summary, whyTrending } = splitSnsAnnotation(asset);
                          if (!summary && !whyTrending) return null;
                          return (
                            <div className="mt-1 space-y-0.5">
                              {summary &&
                                editable({
                                  as: "p",
                                  value: summary,
                                  slotKey: `sns.${idx}.annotation`,
                                  label: `SNS ${idx + 1} 내용 요약`,
                                  fontSize: 14.5,
                                  onCommit: (val) =>
                                    patchAsset(asset, {
                                      annotation_text: whyTrending ? `${val}\n흥행 요인: ${whyTrending}` : val,
                                    }),
                                  className: `${whyTrending ? "line-clamp-1" : "line-clamp-2"} break-keep text-[14.5px] leading-snug text-ink-muted`,
                                })}
                              {whyTrending && (
                                <p className="line-clamp-1 break-keep text-[13.5px] font-semibold leading-snug text-emphasis">
                                  흥행 요인: {whyTrending}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      {editable({
                        as: "p",
                        value: normalizeSnsMetric(asset.caption ?? ""),
                        slotKey: `sns.${idx}.caption`,
                        label: `SNS ${idx + 1} 지표`,
                        fontSize: 16,
                        singleLine: true,
                        onCommit: (val) => patchAsset(asset, { caption: val }),
                        className: "break-keep text-right text-[16px] font-semibold leading-snug text-ink tabular-nums",
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : isAsIsToBe && slide.as_is_to_be ? (
            <div className="grid h-full grid-cols-3 divide-x divide-line">
              <div className="flex flex-col border-t border-t-ink pr-6 pt-3">
                <span className="shrink-0 text-[17px] font-semibold text-ink-muted">
                  현재 진단
                </span>
                <ul className="mt-4 flex flex-1 flex-col justify-evenly">
                  {slide.as_is_to_be.as_is_points.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 break-keep text-[16px] leading-[1.55] text-ink">
                      <span className="shrink-0">{idx + 1}.</span>
                      <EditableText
                        value={pt}
                        slotKey={`asis.${idx}`}
                        label={`현재 진단 ${idx + 1}`}
                        defaultFontSize={16}
                        isEditMode={isEditMode}
                        selectedSlotKey={selectedSlotKey}
                        styleOverride={styleMap[`asis.${idx}`]}
                        onSelectSlot={onSelectSlot}
                        onEditingChange={setIsActivelyEditing}
                        onCommit={(val) => {
                          const base = slide.as_is_to_be!;
                          onPatchSlide?.({
                            as_is_to_be: {
                              ...base,
                              as_is_points: base.as_is_points.map((p, i) => (i === idx ? val : p)),
                            },
                          });
                        }}
                        className="flex-1"
                      />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col border-t border-t-emphasis px-6 pt-3">
                <span className="shrink-0 text-[17px] font-semibold text-emphasis">
                  핵심 과제
                </span>
                <ul className="mt-4 flex flex-1 flex-col justify-evenly">
                  {slide.as_is_to_be.key_issues.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 break-keep text-[16px] leading-[1.55] text-ink">
                      <span className="shrink-0">{idx + 1}.</span>
                      <EditableText
                        value={pt}
                        slotKey={`keyissue.${idx}`}
                        label={`핵심 과제 ${idx + 1}`}
                        defaultFontSize={16}
                        isEditMode={isEditMode}
                        selectedSlotKey={selectedSlotKey}
                        styleOverride={styleMap[`keyissue.${idx}`]}
                        onSelectSlot={onSelectSlot}
                        onEditingChange={setIsActivelyEditing}
                        onCommit={(val) => {
                          const base = slide.as_is_to_be!;
                          onPatchSlide?.({
                            as_is_to_be: {
                              ...base,
                              key_issues: base.key_issues.map((p, i) => (i === idx ? val : p)),
                            },
                          });
                        }}
                        className="flex-1"
                      />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col border-t border-t-ink pl-6 pt-3">
                <span className="shrink-0 text-[17px] font-semibold text-ink">
                  개선 방향
                </span>
                <ul className="mt-4 flex flex-1 flex-col justify-evenly">
                  {slide.as_is_to_be.to_be_directions.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 break-keep text-[16px] font-semibold leading-[1.55] text-ink">
                      <span className="shrink-0">{idx + 1}.</span>
                      <EditableText
                        value={pt}
                        slotKey={`tobe.${idx}`}
                        label={`개선 방향 ${idx + 1}`}
                        defaultFontSize={16}
                        isEditMode={isEditMode}
                        selectedSlotKey={selectedSlotKey}
                        styleOverride={styleMap[`tobe.${idx}`]}
                        onSelectSlot={onSelectSlot}
                        onEditingChange={setIsActivelyEditing}
                        onCommit={(val) => {
                          const base = slide.as_is_to_be!;
                          onPatchSlide?.({
                            as_is_to_be: {
                              ...base,
                              to_be_directions: base.to_be_directions.map((p, i) => (i === idx ? val : p)),
                            },
                          });
                        }}
                        className="flex-1"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : isProductShowcase && slide.table ? (
            (() => {
              const allEntries = slide.table.rows.map((row, origRowIdx) => ({ row, origRowIdx }));
              const validEntries = allEntries.filter(
                ({ row }) => !HOLLOW_MARKERS.has(String(row[1] ?? "").trim().toLowerCase())
              );
              const items = (validEntries.length > 0 ? validEntries : allEntries).slice(0, 4);
              const commitProdCell = (origRowIdx: number, colIdx: number, nextVal: string) => {
                if (!slide.table) return;
                const nextRows = slide.table.rows.map((r, ri) =>
                  ri === origRowIdx ? r.map((c, ci) => (ci === colIdx ? nextVal : c)) : [...r]
                );
                onPatchSlide?.({ table: { headers: slide.table.headers, rows: nextRows } });
              };
              // 제품 수와 상관없이 제품당 가로 한 줄([이미지] 제품명 | 스펙 목록 | 타깃·출시 | [후기]), 내용 높이에 맞춤 (#29)
              const compactRows = items.length >= 4;
              const showcaseItems = ((chartAssets.find((a) => a.asset_type === "PRODUCT_SHOWCASE")?.metadata ?? {}) as {
                items?: ShowcaseItem[];
              }).items ?? [];
              const extras = items.map(({ row, origRowIdx }) =>
                showcaseItemForRow(showcaseItems, String(row[0] ?? "").trim(), origRowIdx)
              );
              const anyImage = extras.some((e) => e?.local_path);
              const anyReview = extras.some((e) => (e?.reviews ?? []).some((r) => r.text));
              const imgPx = compactRows ? 72 : 120;
              const gridTemplateColumns = [
                anyImage ? `${imgPx}px` : null,
                anyImage ? "200px" : "250px",
                "minmax(0,1fr)",
                anyReview ? "190px" : "240px",
                anyReview ? "270px" : null,
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div className="flex h-full flex-col gap-3">
                  {items.map(({ row, origRowIdx }, rIdx) => {
                    const isPrimary = rIdx === 0;
                    const prodName = String(row[0] ?? "-").trim();
                    const specs = splitSpecPoints(String(row[1] ?? ""));
                    // 'A / -' 처럼 일부만 빈 값인 칸은 빈 조각을 뗀다 (BE _cell 과 같은 규칙)
                    const dropHollowParts = (v: unknown) =>
                      String(v ?? "")
                        .split(/\s+\/\s+/)
                        .map((p) => p.trim())
                        .filter((p) => !HOLLOW_MARKERS.has(p.toLowerCase()))
                        .join(" / ");
                    const sideItems = [
                      { label: "주요 고객, 위치", col: 2, text: dropHollowParts(row[2]) },
                      { label: "출시 시기, 가격대", col: 3, text: dropHollowParts(row[3]) },
                    ].filter((it) => it.text);
                    const cardEv = findEvidenceForText(`${prodName} ${String(row[1] ?? "")}`, slide, bundle);
                    const extra = extras[rIdx];
                    const reviews = (extra?.reviews ?? []).filter((r) => r.text).slice(0, 2);
                    const reviewIsSummary = reviews.length > 0 && reviews.every((r) => r.kind === "SUMMARY");
                    return (
                      <div
                        key={origRowIdx}
                        style={{ gridTemplateColumns }}
                        className={`grid min-h-0 shrink-0 items-center gap-5 border-t border-line ${
                          compactRows ? "py-2.5" : "py-4"
                        }`}
                      >
                        {anyImage && (
                          <div
                            className="flex items-center justify-center overflow-hidden"
                            style={{ width: imgPx, height: imgPx }}
                          >
                            {extra?.local_path ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={resolveMediaUrl(bundle.project.id, extra.local_path) ?? undefined}
                                alt={`${prodName} 제품 이미지`}
                                className="h-full w-full object-contain"
                              />
                            ) : null}
                          </div>
                        )}
                        <div className="flex min-w-0 items-stretch gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={` tabular-nums text-[13px] font-semibold tabular-nums ${
                                  isPrimary ? "text-emphasis" : "text-ink-subtle"
                                }`}
                              >
                                {String(rIdx + 1).padStart(2, "0")}
                              </span>
                              {isPrimary && (
                                <span className="text-[11px] font-semibold text-emphasis">
                                  주력 라인업
                                </span>
                              )}
                            </div>
                            <EditableText
                              as="h3"
                              value={prodName}
                              slotKey={`prod.${origRowIdx}.0`}
                              label={`제품 ${rIdx + 1} 이름`}
                              defaultFontSize={19}
                              isEditMode={isEditMode}
                              selectedSlotKey={selectedSlotKey}
                              styleOverride={styleMap[`prod.${origRowIdx}.0`]}
                              onSelectSlot={onSelectSlot}
                              onEditingChange={setIsActivelyEditing}
                              singleLine
                              onCommit={(val) => commitProdCell(origRowIdx, 0, val)}
                              className="mt-1 block break-keep text-[19px] font-semibold leading-snug text-ink"
                            />
                          </div>
                        </div>

                        <EvidenceHoverWrap
                          evidence={cardEv}
                          disabled={isActivelyEditing}
                          onSelectFact={onSelectFact}
                          className=""
                        >
                          <span
                            className={`text-[12px] font-semibold ${isPrimary ? "text-emphasis" : "text-ink-muted"}`}
                          >
                            핵심 스펙 및 차별점
                          </span>
                          <ul className={compactRows ? "mt-1 flex flex-wrap gap-x-4 gap-y-0.5" : "mt-1.5 space-y-1"}>
                            {(specs.length > 0 ? specs : ["-"]).map((spec, sIdx) => (
                              <li key={sIdx} className="flex items-start gap-2 text-[15px] font-semibold leading-snug text-ink">
                                <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${isPrimary ? "bg-emphasis" : "bg-ink"}`} />
                                <EditableText
                                  value={spec}
                                  slotKey={`prod.${origRowIdx}.1.${sIdx}`}
                                  label={`제품 ${rIdx + 1} 스펙 ${sIdx + 1}`}
                                  defaultFontSize={15}
                                  isEditMode={isEditMode}
                                  selectedSlotKey={selectedSlotKey}
                                  styleOverride={styleMap[`prod.${origRowIdx}.1.${sIdx}`]}
                                  onSelectSlot={onSelectSlot}
                                  onEditingChange={setIsActivelyEditing}
                                  singleLine
                                  onCommit={(val) => {
                                    const next = specs.length > 0 ? [...specs] : [""];
                                    next[sIdx] = val.trim();
                                    commitProdCell(origRowIdx, 1, next.filter(Boolean).join(" / "));
                                  }}
                                  className="break-keep"
                                />
                              </li>
                            ))}
                          </ul>
                        </EvidenceHoverWrap>

                        <div className="min-w-0 space-y-2">
                          {sideItems.map((it) => (
                            <div key={it.col}>
                              <span className="text-[11px] font-semibold text-ink-muted">{it.label}</span>
                              <EditableText
                                as="p"
                                value={it.text}
                                slotKey={`prod.${origRowIdx}.${it.col}`}
                                label={`제품 ${rIdx + 1} ${it.label}`}
                                defaultFontSize={14}
                                isEditMode={isEditMode}
                                selectedSlotKey={selectedSlotKey}
                                styleOverride={styleMap[`prod.${origRowIdx}.${it.col}`]}
                                onSelectSlot={onSelectSlot}
                                onEditingChange={setIsActivelyEditing}
                                onCommit={(val) => commitProdCell(origRowIdx, it.col, val)}
                                className="mt-0.5 break-keep text-[14px] leading-snug text-ink"
                              />
                            </div>
                          ))}
                        </div>

                        {anyReview && (
                          <div className="min-w-0">
                            {reviews.length > 0 ? (
                              <div>
                                <span className="text-[11px] font-semibold text-ink-muted">
                                  {reviewIsSummary ? "소비자 후기 요약" : "소비자 후기"}
                                </span>
                                <ul className="mt-1 space-y-1">
                                  {reviews.map((rv, vIdx) => {
                                    const tone = rv.tone ?? "";
                                    const body = (
                                      <>
                                        <span
                                          className={`mr-1 font-semibold ${
                                            tone === "POSITIVE"
                                              ? "text-ink"
                                              : tone === "NEGATIVE"
                                                ? "text-negative"
                                                : "text-ink-subtle"
                                          }`}
                                        >
                                          {tone === "POSITIVE" ? "+" : tone === "NEGATIVE" ? "−" : "-"}
                                        </span>
                                        <span className="text-ink">{rv.text}</span>
                                        {rv.source_name ? (
                                          <span className="ml-1.5 text-[11px] text-ink-subtle">
                                            {/^[a-z_]+$/.test(rv.source_name) // 채널 키(naver_blog 등)는 사람이 읽는 이름으로
                                              ? CHANNEL_META[normalizeChannelKey(rv.source_name)].label
                                              : rv.source_name}
                                          </span>
                                        ) : null}
                                      </>
                                    );
                                    return (
                                      <li key={vIdx} className="break-keep text-[13px] leading-snug">
                                        {rv.source_url ? (
                                          <a href={rv.source_url} target="_blank" rel="noreferrer" className="hover:underline">
                                            {body}
                                          </a>
                                        ) : (
                                          body
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : screenAsset ? (
            (() => {
              const meta = (screenAsset.metadata ?? {}) as {
                channel_type?: string;
                domain?: string;
                source_url?: string | null;
                screen_title?: string;
                published_at?: string;
                screen_snippet?: string;
                metrics_badges?: string[];
                annotations?: Array<{ num?: number; zone?: string; label?: string; detail?: string }>;
              };
              const chType = String(meta.channel_type ?? "WEB").toUpperCase();
              const domain = String(meta.domain ?? "수집 원문");
              const imgUrl = screenAsset.local_path
                ? resolveMediaUrl(bundle.project.id, screenAsset.local_path)
                : null;
              const annotations = (meta.annotations ?? []).slice(0, 3);
              const badges = (meta.metrics_badges ?? []).slice(0, 3);
              return (
                <div className="grid h-full grid-cols-12 items-stretch gap-5">
                  <div className="col-span-7 flex min-h-0 flex-col justify-between border-b border-line pb-2">
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line pb-2 text-[12px]">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 text-[10px] font-semibold text-ink">
                            {chType}
                          </span>
                          {meta.source_url && isHttpUrl(meta.source_url) ? (
                            <a
                              href={meta.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="break-all font-semibold text-emphasis underline decoration-emphasis/40 underline-offset-2 hover:text-ink"
                            >
                              {domain} ↗
                            </a>
                          ) : (
                            <span className="break-all font-semibold text-ink-muted">{domain}</span>
                          )}
                        </div>
                        <span className="shrink-0 tabular-nums text-[11px] text-ink-muted tabular-nums">
                          {meta.published_at ?? "-"}
                        </span>
                      </div>

                      {/* Structured 3 Explicit Content Zones (clean evidence frame without floating pins) */}
                      <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 pt-3">
                        {/* Zone ①: Thumbnail & Headline */}
                        <div className="flex min-h-0 flex-1 items-start gap-3.5">
                          <div className="flex min-w-0 flex-1 items-start gap-3.5">
                            {imgUrl && (
                              <div className="h-full max-h-36 w-40 shrink-0 overflow-hidden">
                                <img
                                  src={imgUrl}
                                  alt={meta.screen_title ?? screenAsset.title}
                                  className="h-full w-full object-cover"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = "none";
                                  }}
                                />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <span className="text-[11px] font-semibold text-ink-muted">
                                수집 원문 제목 및 비주얼
                              </span>
                              <h3 className="mt-1 break-keep text-[16px] font-semibold leading-snug text-ink">
                                {editable({
                                  value: meta.screen_title ?? screenAsset.title,
                                  slotKey: "screen.title",
                                  label: "원문 제목",
                                  fontSize: 16,
                                  onCommit: (val) => patchAssetMetadata(screenAsset, (m) => ({ ...m, screen_title: val })),
                                })}
                              </h3>
                            </div>
                          </div>
                        </div>

                        {/* Zone ②: Metrics Bar */}
                        <div className="flex shrink-0 items-center gap-3 border-t border-line pt-2.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                            {badges.length > 0 ? (
                              badges.map((b, bIdx) => (
                                <span
                                  key={bIdx}
                                  className={`text-[12px] font-semibold tabular-nums ${
                                    bIdx === 0 ? "text-emphasis" : "text-ink"
                                  }`}
                                >
                                  {b}
                                </span>
                              ))
                            ) : (
                              <span className="text-[12px] text-ink-muted">
                                핵심 반응 지표
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Zone ③: Excerpt / Caption Evidence */}
                        <div className="flex shrink-0 items-start gap-3 border-t border-line pt-2.5">
                          <p className="min-w-0 flex-1 break-keep text-[13px] leading-relaxed text-ink">
                            &ldquo;
                            {editable({
                              value: meta.screen_snippet ?? screenAsset.caption ?? "",
                              slotKey: "screen.snippet",
                              label: "원문 발췌",
                              fontSize: 13.5,
                              onCommit: (val) => patchAssetMetadata(screenAsset, (m) => ({ ...m, screen_snippet: val })),
                            })}
                            &rdquo;
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="col-span-5 flex min-h-0 flex-col justify-between divide-y divide-line border-b border-line pb-2">
                    {annotations.map((ann, aIdx) => (
                      <div
                        key={aIdx}
                        className="flex flex-1 items-center gap-3.5 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="break-keep text-[15px] font-semibold text-ink">
                            {editable({
                              value: ann.label ?? `포인트 ${aIdx + 1}`,
                              slotKey: `screen.ann.${aIdx}.label`,
                              label: `포인트 ${aIdx + 1} 제목`,
                              fontSize: 15.5,
                              singleLine: true,
                              onCommit: (val) =>
                                patchAssetMetadata(screenAsset, (m) => ({
                                  ...m,
                                  annotations: replaceAt(meta.annotations, aIdx, { ...ann, label: val }),
                                })),
                            })}
                          </p>
                          <p className="mt-1 break-keep text-[14px] leading-relaxed text-ink-muted">
                            {editable({
                              value: ann.detail ?? "",
                              slotKey: `screen.ann.${aIdx}.detail`,
                              label: `포인트 ${aIdx + 1} 설명`,
                              fontSize: 14,
                              onCommit: (val) =>
                                patchAssetMetadata(screenAsset, (m) => ({
                                  ...m,
                                  annotations: replaceAt(meta.annotations, aIdx, { ...ann, detail: val }),
                                })),
                            })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()
          ) : isChannelCards && slide.table ? (
            (() => {
              const rows = slide.table.rows.slice(0, 6);
              const metricsOf = (row: unknown[]) => {
                const cell = (i: number) => {
                  const v = String(row[i] ?? "").trim();
                  return v === "" || v === "-" || v === "확인 못 함" ? "" : v;
                };
                const ratioCell = cell(4);
                const hit = ratioCell.match(/([\d,.]+)\s*배/);
                const ratio = hit ? Number(hit[1].replace(/,/g, "")) : NaN;
                return { avgText: cell(3), ratio: Number.isFinite(ratio) ? ratio : null, ratioText: ratioCell, basis: cell(5) };
              };
              const hasViews = rows.some((r) => metricsOf(r).avgText);
              // 카드 안 텍스트도 표 칸과 같은 값을 바로 고칠 수 있게 한다
              const channelCell = (rIdx: number, col: number, value: string, label: string, fontSize: number, className: string) => (
                <EditableText
                  value={value}
                  slotKey={`channel.${rIdx}.${col}`}
                  label={label}
                  defaultFontSize={fontSize}
                  isEditMode={isEditMode}
                  selectedSlotKey={selectedSlotKey}
                  styleOverride={styleMap[`channel.${rIdx}.${col}`]}
                  onSelectSlot={onSelectSlot}
                  onEditingChange={setIsActivelyEditing}
                  singleLine
                  onCommit={(val) => {
                    if (!slide.table) return;
                    const nextRows = slide.table.rows.map((r, ri) =>
                      ri === rIdx ? r.map((c, ci) => (ci === col ? val : c)) : [...r]
                    );
                    onPatchSlide?.({ table: { headers: slide.table.headers, rows: nextRows } });
                  }}
                  className={className}
                />
              );
              return (
                <div
                  className={`grid h-full content-start gap-5 ${
                    rows.length >= 3 ? "grid-cols-3" : rows.length === 2 ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {rows.map((row, idx) => {
                    const key = normalizeChannelKey(String(row[0] ?? ""));
                    const m = metricsOf(row);
                    const r = m.ratio;
                    const followerPct = r && r > 1 ? Math.max(0.6, 100 / r) : 100;
                    const viewPct = r ? Math.min(r, 1) * 100 : 100;
                    return (
                      <div
                        key={idx}
                        className={`flex flex-col justify-between gap-4 border-t border-line pt-4 ${
                          hasViews ? "min-h-[250px]" : "min-h-[150px]"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <ChannelGlyph channelKey={key} size={34} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[17px] font-semibold text-ink">{CHANNEL_META[key].label}</p>
                            {channelCell(idx, 1, String(row[1] ?? ""), `채널 ${idx + 1} 계정`, 14, "block break-all text-[14px] text-ink-muted")}
                          </div>
                          {r && r >= 2 ? (
                            <span className="shrink-0 text-[13px] font-semibold text-emphasis tabular-nums">
                              팔로워의 {channelCell(idx, 4, m.ratioText, `채널 ${idx + 1} 팔로워 대비`, 13, "")}
                            </span>
                          ) : null}
                        </div>
                        {hasViews ? (
                          <>
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-[13px] font-semibold text-ink-muted">팔로워 / 구독자</p>
                                <p className="text-[28px] font-semibold leading-tight tabular-nums text-ink">
                                  {channelCell(idx, 2, String(row[2] ?? "-"), `채널 ${idx + 1} 팔로워`, 28, "")}
                                </p>
                              </div>
                              <div>
                                <p className="text-[13px] font-semibold text-ink-muted">인기 게시물 평균 조회</p>
                                <p
                                  className={`text-[28px] font-semibold leading-tight tabular-nums ${
                                    m.avgText ? "text-emphasis" : "text-ink-subtle"
                                  }`}
                                >
                                  {channelCell(idx, 3, m.avgText || "-", `채널 ${idx + 1} 평균 조회`, 28, "")}
                                </p>
                              </div>
                            </div>
                            {m.avgText ? (
                              <div className="space-y-1.5">
                                {[
                                  { label: "팔로워", pct: followerPct, cls: "bg-ink-subtle" },
                                  { label: "평균 조회", pct: viewPct, cls: "bg-emphasis" },
                                ].map((b) => (
                                  <div key={b.label} className="flex items-center gap-3">
                                    <span className="w-[64px] shrink-0 text-[12px] text-ink-muted">{b.label}</span>
                                    <div className="h-[10px] flex-1 bg-line">
                                      <div className={`h-full ${b.cls}`} style={{ width: `${b.pct}%` }} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            {m.basis ? (
                              <p className="text-[12px] text-ink-subtle">
                                {channelCell(idx, 5, m.basis, `채널 ${idx + 1} 집계 기준`, 12, "")}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <div>
                            <p className="text-[13px] font-semibold text-ink-muted">팔로워 / 구독자</p>
                            <p
                              className={`text-[30px] font-semibold leading-tight tabular-nums ${
                                idx === 0 ? "text-emphasis" : "text-ink"
                              }`}
                            >
                              {channelCell(idx, 2, String(row[2] ?? "-"), `채널 ${idx + 1} 팔로워`, 30, "")}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : isScenarioCards && slide.table ? (
            <div
              className={`grid h-full gap-5 ${
                slide.table.rows.length >= 3 ? "grid-cols-3" : slide.table.rows.length === 2 ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              {slide.table.rows.slice(0, 3).map((row, idx) => {
                const cell = (i: number) => String(row[i] ?? "").trim();
                // 세 칸이 같은 높이에 정렬되도록 빈 값도 자리를 지키고 "-" 로 보인다
                const parts: Array<{ label: string; text: string; cls: string; col: number }> = [
                  { label: "제약", text: cell(1), cls: "text-ink-muted", col: 1 },
                  { label: "얻는 것", text: cell(2), cls: "text-ink", col: 2 },
                  { label: "잃는 것", text: cell(3), cls: "text-negative", col: 3 },
                ].map((p) => ({ ...p, text: p.text || "-" }));
                return (
                  <div
                    key={idx}
                    className="flex min-h-0 flex-col border-t border-line pt-4"
                  >
                    {editable({
                      as: "p",
                      value: cell(0),
                      slotKey: `scenario.${idx}.0`,
                      label: `시나리오 ${idx + 1} 이름`,
                      fontSize: 22,
                      singleLine: true,
                      onCommit: (val) => commitTableCell(idx, 0, val),
                      className: `shrink-0 break-keep pb-4 text-[22px] font-semibold leading-snug ${idx === 0 ? "text-emphasis" : "text-ink"}`,
                    })}
                    <div className="grid min-h-0 flex-1 grid-rows-3">
                    {parts.map((p) => (
                      <div key={p.label} className="min-h-0 border-t border-line pt-3">
                        <p className={`text-[14px] font-semibold ${p.cls}`}>{p.label}</p>
                        {editable({
                          as: "p",
                          value: p.text,
                          slotKey: `scenario.${idx}.${p.col}`,
                          label: `시나리오 ${idx + 1} ${p.label}`,
                          fontSize: p.text.length <= 18 ? 20 : p.text.length <= 34 ? 18 : 16,
                          onCommit: (val) => commitTableCell(idx, p.col, val),
                          // 칸을 채우되 긴 문장은 한 단계씩 줄여 넘치지 않게 한다
                          className: `mt-1.5 break-keep leading-snug text-ink ${
                            p.text.length <= 18 ? "text-[20px]" : p.text.length <= 34 ? "text-[18px]" : "text-[16px]"
                          }`,
                        })}
                      </div>
                    ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : caseAsset ? (
            (() => {
              const meta = (caseAsset.metadata ?? {}) as {
                frames?: Array<{
                  tag?: string;
                  title?: string;
                  caption?: string;
                  local_path?: string | null;
                }>;
                hero_metric_value?: string;
                hero_metric_label?: string;
                execution_points?: string[];
                voc_bubbles?: Array<{ source?: string; quote?: string; tone?: string }>;
              };
              const frames = (meta.frames ?? []).slice(0, 3);
              const execPts = (meta.execution_points ?? []).slice(0, 3);
              const vocBubbles = (meta.voc_bubbles ?? []).slice(0, 3);
              const heroValue = (meta.hero_metric_value ?? "").trim();
              const hasLeft = Boolean(heroValue) || execPts.length > 0;
              const hasRight = vocBubbles.length > 0;
              return (
                <div className="flex h-full flex-col justify-between gap-3">
                  {frames.length > 0 && (
                  <div className="grid shrink-0 grid-cols-3 gap-3.5">
                    {frames.map((fr, idx) => {
                      const imgUrl = fr.local_path
                        ? resolveMediaUrl(bundle.project.id, fr.local_path)
                        : null;
                      return (
                        <div
                          key={idx}
                          className="flex gap-3 border-t border-line pt-3"
                        >
                          {imgUrl && (
                            <div className="h-20 w-24 shrink-0 overflow-hidden">
                              <img
                                src={imgUrl}
                                alt={fr.title ?? `CUT ${idx + 1}`}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = "none";
                                }}
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <span
                              className={`inline-block text-[13px] font-semibold ${
                                idx === 0 ? "text-emphasis" : "text-ink"
                              }`}
                            >
                              {fr.tag ?? `CUT 0${idx + 1}`}
                            </span>
                            <p className="break-keep text-[15px] font-semibold leading-snug text-ink">
                              {editable({
                                value: cleanSnsText(fr.title ?? "") || "-",
                                slotKey: `case.frame.${idx}.title`,
                                label: `컷 ${idx + 1} 제목`,
                                fontSize: 13.5,
                                onCommit: (val) =>
                                  patchAssetMetadata(caseAsset, (m) => ({
                                    ...m,
                                    frames: replaceAt(meta.frames, idx, { ...fr, title: val }),
                                  })),
                              })}
                            </p>
                            {fr.caption && (
                              <p className="break-keep text-[14px] text-ink-muted">
                                {editable({
                                  value: /좋아요|조회/.test(fr.caption) ? normalizeSnsMetric(fr.caption) : fr.caption,
                                  slotKey: `case.frame.${idx}.caption`,
                                  label: `컷 ${idx + 1} 캡션`,
                                  fontSize: 12,
                                  singleLine: true,
                                  onCommit: (val) =>
                                    patchAssetMetadata(caseAsset, (m) => ({
                                      ...m,
                                      frames: replaceAt(meta.frames, idx, { ...fr, caption: val }),
                                    })),
                                })}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}

                  {(() => {
                    // 왼쪽(핵심 수치·진행 방식)과 오른쪽(소비자 반응)이 같은 격자를 써서
                    // 위 구분선·행 구분선·아래 끝이 같은 높이에 맞춰진다
                    const rowCount = Math.max(execPts.length, vocBubbles.length, 1);
                    const rowsStyle = { gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))` };
                    const leftSpan = hasRight ? "col-span-5" : "col-span-12";
                    const rightSpan = hasLeft ? "col-span-7" : "col-span-12";
                    return (
                  <div className="grid min-h-0 flex-1 grid-cols-12 grid-rows-[auto_minmax(0,1fr)] gap-x-6">
                    {hasLeft && (
                      <div className={`${leftSpan} border-t border-emphasis pt-2.5 pb-3`}>
                        {heroValue ? (
                          <>
                            <p className="text-[30px] font-semibold leading-tight text-emphasis tabular-nums">
                              {editable({
                                value: heroValue,
                                slotKey: "case.hero.value",
                                label: "핵심 수치",
                                fontSize: 30,
                                singleLine: true,
                                onCommit: (val) => patchAssetMetadata(caseAsset, (m) => ({ ...m, hero_metric_value: val })),
                              })}
                            </p>
                            {meta.hero_metric_label && (
                              <p className="mt-1 break-keep text-[15px] font-semibold text-ink-muted">
                                {editable({
                                  value: meta.hero_metric_label,
                                  slotKey: "case.hero.label",
                                  label: "핵심 수치 설명",
                                  fontSize: 15,
                                  singleLine: true,
                                  onCommit: (val) => patchAssetMetadata(caseAsset, (m) => ({ ...m, hero_metric_label: val })),
                                })}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-[16px] font-semibold text-ink">진행 방식</p>
                        )}
                      </div>
                    )}
                    {hasRight && (
                      <div className={`${rightSpan} border-t border-ink pt-2.5 pb-3`}>
                        <p className="text-[16px] font-semibold text-ink">소비자 반응 (VOC)</p>
                      </div>
                    )}

                    {hasLeft && (
                      <div className={`${leftSpan} flex min-h-0 flex-col border-b border-line`}>
                        <p className="shrink-0 pb-1.5 text-[14px] font-semibold text-ink-muted">
                          {heroValue && execPts.length > 0 ? "진행 방식" : " "}
                        </p>
                        <ol className="grid min-h-0 flex-1" style={rowsStyle}>
                          {execPts.map((pt, pIdx) => (
                            <li
                              key={pIdx}
                              className="flex min-h-0 gap-2 border-t border-line pt-2.5 break-keep text-[15px] leading-snug text-ink"
                            >
                              <span className="shrink-0 tabular-nums font-semibold text-ink-muted">
                                {pIdx + 1}.
                              </span>
                              <span className="min-w-0">
                                {editable({
                                  value: pt,
                                  slotKey: `case.exec.${pIdx}`,
                                  label: `진행 방식 ${pIdx + 1}`,
                                  fontSize: 15,
                                  onCommit: (val) =>
                                    patchAssetMetadata(caseAsset, (m) => ({
                                      ...m,
                                      execution_points: replaceAt(meta.execution_points, pIdx, val),
                                    })),
                                })}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {hasRight && (
                      <div className={`${rightSpan} flex min-h-0 flex-col border-b border-line`}>
                        <p className="shrink-0 pb-1.5 text-[14px] font-semibold text-transparent" aria-hidden>
                          &nbsp;
                        </p>
                        <div className="grid min-h-0 flex-1" style={rowsStyle}>
                          {vocBubbles.map((bub, bIdx) => {
                            const tone = bub.tone ?? "neutral";
                            const txtCls =
                              tone === "positive"
                                ? "text-ink"
                                : tone === "negative"
                                  ? "text-negative"
                                  : "text-ink-muted";
                            return (
                              <EvidenceHoverWrap
                                key={bIdx}
                                evidence={findEvidenceForText(bub.quote ?? "", slide, bundle)}
                                disabled={isActivelyEditing}
                                onSelectFact={onSelectFact}
                                className="min-h-0 border-t border-line pt-2.5"
                              >
                                <p className={`break-keep text-[13px] font-semibold ${txtCls}`}>
                                  {bub.source
                                    ? /^[a-z_]+$/.test(bub.source) // 채널 키(news_press 등)만 사람이 읽는 이름으로
                                      ? CHANNEL_META[normalizeChannelKey(bub.source)].label
                                      : bub.source
                                    : "소비자 반응"}
                                </p>
                                <p className="mt-1 break-keep text-[15px] leading-snug text-ink">
                                  &ldquo;
                                  {editable({
                                    value: bub.quote ?? "",
                                    slotKey: `case.voc.${bIdx}`,
                                    label: `소비자 반응 ${bIdx + 1}`,
                                    fontSize: 15,
                                    onCommit: (val) =>
                                      patchAssetMetadata(caseAsset, (m) => ({
                                        ...m,
                                        voc_bubbles: replaceAt(meta.voc_bubbles, bIdx, { ...bub, quote: val }),
                                      })),
                                  })}
                                  &rdquo;
                                </p>
                              </EvidenceHoverWrap>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                    );
                  })()}
                </div>
              );
            })()
          ) : isHashtag3Way ? (
            <div className="h-full min-h-0">
              {renderChartAsset(
                chartAssets.find((a) => a.asset_type === "HASHTAG_3WAY_COMPARISON") ?? chartAssets[0],
                bundle
              )}
            </div>
          ) : isVocKeywords && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              // 4-3 반응 키워드 순위: 표 [구분, 반응 키워드, 언급 수, 비중] → 긍정·아쉬움 두 열 막대 (집계값이라 편집하지 않는다)
              type KwRow = { keyword: string; count: number; countLabel: string; share: string };
              const groups: { pos: KwRow[]; neg: KwRow[] } = { pos: [], neg: [] };
              slide.table.rows.forEach((row) => {
                const kind = String(row[0] ?? "").trim();
                const keyword = String(row[1] ?? "").trim();
                const countLabel = String(row[2] ?? "").trim();
                const count = Number.parseInt(countLabel.replace(/[^0-9]/g, ""), 10) || 0;
                if (!keyword) return;
                const item = { keyword, count, countLabel, share: String(row[3] ?? "").trim() };
                (kind === "긍정" ? groups.pos : groups.neg).push(item);
              });
              const maxCount = Math.max(1, ...groups.pos.map((r) => r.count), ...groups.neg.map((r) => r.count));
              // BE 불릿이 '긍정 …(표본 적음)' / '아쉬움: …(표본 적음)' 처럼 알려준다 → 열 제목에 같은 표시
              const smallSample = (label: string) =>
                slide.bullets.some((b) => b.claim.startsWith(label) && b.claim.includes("(표본 적음)"));
              return (
                <div className="grid h-full grid-cols-2 items-stretch gap-x-6">
                  {[
                    { title: "긍정 반응 키워드", label: "긍정", items: groups.pos, accent: "text-ink border-ink", bar: "bg-ink" },
                    { title: "아쉬움 반응 키워드 (부정, 혼합)", label: "아쉬움", items: groups.neg, accent: "text-negative border-negative", bar: "bg-negative" },
                  ].map((col) => (
                    <div key={col.title} className="flex h-full min-h-0 flex-col border-b border-line">
                      <div className={`flex shrink-0 items-center gap-2 border-t pt-2.5 pb-3 text-[16px] font-semibold ${col.accent}`}>
                        {col.title}
                        {smallSample(col.label) && (
                          <span
                            className="rounded-[8px] border border-line px-1.5 py-px text-[13px] font-medium text-ink-muted"
                            title="같은 방향 발화가 10건 미만이라 순위는 참고용"
                          >
                            표본 적음
                          </span>
                        )}
                      </div>
                      {col.items.length === 0 ? (
                        <div className="flex-1 border-t border-line pt-2.5 text-[17px] text-ink-muted">
                          반복 언급(2건 이상) 키워드 없음
                        </div>
                      ) : (
                        <div
                          className="grid min-h-0 flex-1"
                          style={{
                            gridTemplateRows: `repeat(${Math.max(groups.pos.length, groups.neg.length, 1)}, minmax(0, 1fr))`,
                          }}
                        >
                          {col.items.map((item, idx) => (
                            <div key={item.keyword} className="flex min-h-0 items-center gap-3 border-t border-line">
                              <span className="w-6 shrink-0 text-[15px] tabular-nums text-ink-subtle">{idx + 1}</span>
                              <span className="w-[132px] shrink-0 break-keep text-[18px] font-semibold leading-snug text-ink">
                                {item.keyword}
                              </span>
                              <div className="relative h-3 min-w-0 flex-1 bg-surface">
                                <div
                                  className={`absolute inset-y-0 left-0 ${col.bar}`}
                                  style={{ width: `${Math.max(4, (item.count / maxCount) * 100)}%` }}
                                />
                              </div>
                              <span className="w-[92px] shrink-0 text-right tabular-nums">
                                <span className="text-[18px] font-semibold text-ink">{item.countLabel}</span>
                                {item.share && <span className="ml-1.5 text-[14px] text-ink-muted">{item.share}</span>}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()
          ) : isVocQuotes && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              const headers = slide.table.headers;
              const isTwoColContrast =
                headers.length === 2 &&
                (/긍정|이유/.test(headers[0] ?? "") && /부정|이탈|우려|허들/.test(headers[1] ?? ""));

              // 편집 결과를 원래 표 칸에 되돌려 쓰도록 행·열 위치와 [출처] 접두 여부를 함께 기억한다
              type VocQuote = { src: string; text: string; row: number; col: number; bracketed: boolean };
              const parseBracketSrc = (
                raw: string,
                fallbackSrc: string,
                row: number,
                col: number
              ): VocQuote => {
                const trimmed = raw.trim();
                const m = trimmed.match(/^\[([^\]]{1,24})\]\s*(.+)$/);
                if (m) return { src: m[1].trim(), text: m[2].trim(), row, col, bracketed: true };
                return { src: fallbackSrc, text: trimmed, row, col, bracketed: false };
              };

              const posQuotes: VocQuote[] = [];
              const negQuotes: VocQuote[] = [];

              if (isTwoColContrast) {
                slide.table.rows.forEach((row, rowIdx) => {
                  const rawP = String(row[0] ?? "").trim();
                  const rawN = String(row[1] ?? "").trim();
                  if (rawP && rawP !== "-" && !rawP.includes("추가 긍정 원문")) {
                    posQuotes.push(parseBracketSrc(rawP, "긍정 실사용", rowIdx, 0));
                  }
                  if (rawN && rawN !== "-" && !rawN.includes("보완 수집 필요")) {
                    negQuotes.push(parseBracketSrc(rawN, "부정, 우려", rowIdx, 1));
                  }
                });
              } else {
                const sentIdx = headers.findIndex((h) => /감성|긍\/부정|구분|유형/.test(h));
                const srcIdx = headers.findIndex((h) => /채널|출처|키워드/.test(h));
                const quoteIdx = headers.findIndex((h) => /발화|내용|요약|코멘트/.test(h));
                slide.table.rows.forEach((row, rowIdx) => {
                  const sent = sentIdx >= 0 ? String(row[sentIdx] ?? "") : "";
                  const src =
                    (srcIdx >= 0 ? String(row[srcIdx] ?? "") : String(row[0] ?? "")).trim() ||
                    "소비자 반응";
                  const text =
                    quoteIdx >= 0
                      ? String(row[quoteIdx] ?? "").trim()
                      : row
                          .map((c) => String(c ?? "").trim())
                          .filter(Boolean)
                          .join(", ");
                  if (!text || text === "-") return;
                  const isNeg = /부정|불만|우려|이슈|허들|-/.test(sent);
                  // 발화 열이 없으면 여러 칸을 이어 붙인 문장이라 원래 칸으로 되돌릴 수 없다 (col = -1)
                  (isNeg ? negQuotes : posQuotes).push(
                    parseBracketSrc(text, src, rowIdx, quoteIdx >= 0 ? quoteIdx : -1)
                  );
                });
              }

              if (posQuotes.length === 0 && negQuotes.length === 0) {
                return <div className="h-full min-h-0">{renderTable(slide.table)}</div>;
              }
              return (
                <div className="grid h-full grid-cols-2 items-stretch gap-x-6">
                  {[
                    {
                      title: `긍정 소비자 반응 (${posQuotes.length}건)`,
                      items: posQuotes.slice(0, 4),
                      accent: "text-ink border-ink",
                      bar: "bg-ink",
                    },
                    {
                      title: `부정 및 개선 요구 반응 (${negQuotes.length}건)`,
                      items: negQuotes.slice(0, 4),
                      accent: "text-negative border-negative",
                      bar: "bg-negative",
                    },
                  ].map((col, cIdx) => (
                    <div
                      key={cIdx}
                      className="flex h-full min-h-0 flex-col border-b border-line"
                    >
                      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                        <div className={`shrink-0 border-t pt-2.5 pb-3 text-[16px] font-semibold ${col.accent}`}>
                          {col.title}
                        </div>
                        {col.items.length === 0 ? (
                          <div className="flex-1 border-t border-line pt-2.5 text-[17px] text-ink-muted">
                            -
                          </div>
                        ) : (
                          // 두 열이 같은 행 수로 나눠 행 구분선이 같은 높이에 온다
                          <div
                            className="grid min-h-0 flex-1"
                            style={{
                              gridTemplateRows: `repeat(${Math.max(Math.min(posQuotes.length, 4), Math.min(negQuotes.length, 4), 1)}, minmax(0, 1fr))`,
                            }}
                          >
                            {col.items.map((item, qIdx) => {
                              const ev = findEvidenceForText(item.text, slide, bundle);
                              const vKey = `voc.${cIdx}.${qIdx}`;
                              return (
                                <EvidenceHoverWrap
                                  key={qIdx}
                                  evidence={ev}
                                  disabled={isActivelyEditing}
                                  onSelectFact={onSelectFact}
                                  className="flex min-h-0 gap-3 border-t border-line pt-3"
                                >
                                  <div className="min-w-0 flex-1">
                                    {(() => {
                                      // '키워드 N건, 채널' (4-3 키워드 순위 기준 대표 발화) → 키워드·건수를 칩으로 구분
                                      const km = item.src.match(/^(.+?)\s(\d+건),\s*(.+)$/);
                                      if (!km) {
                                        return (
                                          <p className="break-keep text-[13px] font-semibold text-ink-muted">{item.src}</p>
                                        );
                                      }
                                      return (
                                        <p className="flex flex-wrap items-center gap-x-2 break-keep text-[13px] font-semibold text-ink-muted">
                                          <span
                                            className={`rounded-[8px] border px-1.5 py-px ${cIdx === 0 ? "border-ink text-ink" : "border-negative text-negative"}`}
                                            title="4-3 반응 키워드 순위의 키워드와 언급 수"
                                          >
                                            {km[1]} {km[2]}
                                          </span>
                                          <span>{km[3]}</span>
                                        </p>
                                      );
                                    })()}
                                    {item.col >= 0 ? (
                                      <p className={`mt-0.5 break-keep leading-snug text-ink ${item.text.length <= 26 ? "text-[19px]" : item.text.length <= 52 ? "text-[17px]" : "text-[15px]"}`}>
                                        {isTwoColContrast ? null : <>&ldquo;</>}
                                        {editable({
                                          value: item.text,
                                          slotKey: vKey,
                                          label: `VOC 발화 (${cIdx === 0 ? "긍정" : "부정"} ${qIdx + 1})`,
                                          fontSize: item.text.length <= 26 ? 19 : item.text.length <= 52 ? 17 : 15,
                                          onCommit: (val) => {
                                            const clean = val.replace(/^["“]|["”]$/g, "");
                                            commitTableCell(
                                              item.row,
                                              item.col,
                                              item.bracketed ? `[${item.src}] ${clean}` : clean
                                            );
                                          },
                                        })}
                                        {isTwoColContrast ? null : <>&rdquo;</>}
                                      </p>
                                    ) : (
                                      <p className={`mt-0.5 break-keep leading-snug text-ink ${item.text.length <= 26 ? "text-[19px]" : item.text.length <= 52 ? "text-[17px]" : "text-[15px]"}`}>
                                        &ldquo;{item.text}&rdquo;
                                      </p>
                                    )}
                                  </div>
                                </EvidenceHoverWrap>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          ) : isBrandCompare && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              const sentAsset = chartAssets.find((a) => a.asset_type === "SENTIMENT_STACKED_BAR");
              // 브랜드별 소비자 인식 비교표 — 브랜드마다 한 줄(브랜드 | 긍정 | 우려 | 의미), 본문 높이를 고르게 나눠 채운다.
              const bHeaders = slide.table.headers;
              const bRows = slide.table.rows.slice(0, 6);
              const ownName = (bundle.project.brand_name ?? "").replace(/\s+/g, "").toLowerCase();
              const isOwnBrand = (name: string) => {
                const n = name.replace(/\s+/g, "").toLowerCase();
                return Boolean(ownName) && (n === ownName || n.startsWith(ownName));
              };
              const dash = displayCellText;
              const bCols = { gridTemplateColumns: sentAsset ? "minmax(120px, 1fr) repeat(3, minmax(0, 1.4fr))" : "minmax(150px, 0.9fr) repeat(3, minmax(0, 2fr))" };
              const headLabels = [bHeaders[0] || "브랜드", bHeaders[1] || "긍정", bHeaders[2] || "우려", bHeaders[3] || "의미"];
              const brandCardList = (
                <div className="flex h-full min-h-0 flex-col">
                  <div className="grid shrink-0 border-b border-ink pb-2" style={bCols}>
                    {headLabels.map((h, c) => (
                      <span
                        key={c}
                        className={`px-3 text-[13px] font-semibold ${
                          c === 1 ? "text-ink" : c === 2 ? "text-negative" : "text-ink-subtle"
                        }`}
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col">
                    {bRows.map((row, rIdx) => {
                      const brandName = dash(row[0]);
                      const own = isOwnBrand(brandName);
                      const posChip = dash(row[1]);
                      const negChip = dash(row[2]);
                      const note = dash(row[3]);
                      return (
                        <div
                          key={rIdx}
                          className="grid min-h-0 flex-1 items-center border-b border-line last:border-b-0"
                          style={bCols}
                        >
                          <div className="flex items-center gap-2.5 px-3">
                            <div className="min-w-0">
                              {editable({
                                as: "p",
                                value: brandName,
                                slotKey: `brand.${rIdx}.0`,
                                label: `브랜드 ${rIdx + 1} 이름`,
                                fontSize: 15,
                                onCommit: (val) => commitTableCell(rIdx, 0, val),
                                className: `break-keep text-[15px] font-semibold leading-snug ${own ? "text-emphasis" : "text-ink"}`,
                              })}
                              {own && <p className="text-[11px] font-semibold text-emphasis">자사</p>}
                            </div>
                          </div>
                          <EvidenceHoverWrap
                            evidence={findEvidenceForText(`${brandName} ${posChip}`, slide, bundle)}
                            disabled={isActivelyEditing}
                            onSelectFact={onSelectFact}
                            className="break-keep px-3 text-[14px] font-semibold leading-snug text-ink"
                          >
                            {editable({
                              value: posChip,
                              slotKey: `brand.${rIdx}.1`,
                              label: `브랜드 ${rIdx + 1} 긍정`,
                              fontSize: 14,
                              onCommit: (val) => commitTableCell(rIdx, 1, val),
                            })}
                          </EvidenceHoverWrap>
                          <EvidenceHoverWrap
                            evidence={findEvidenceForText(`${brandName} ${negChip}`, slide, bundle)}
                            disabled={isActivelyEditing}
                            onSelectFact={onSelectFact}
                            className="break-keep px-3 text-[14px] font-semibold leading-snug text-negative"
                          >
                            {editable({
                              value: negChip,
                              slotKey: `brand.${rIdx}.2`,
                              label: `브랜드 ${rIdx + 1} 우려`,
                              fontSize: 14,
                              onCommit: (val) => commitTableCell(rIdx, 2, val),
                            })}
                          </EvidenceHoverWrap>
                          <div className="break-keep px-3 text-[14px] leading-snug text-ink-muted">
                            {editable({
                              value: note,
                              slotKey: `brand.${rIdx}.3`,
                              label: `브랜드 ${rIdx + 1} 의미`,
                              fontSize: 14,
                              onCommit: (val) => commitTableCell(rIdx, 3, val),
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );

              if (sentAsset) {
                return (
                  <div className="grid h-full grid-cols-12 items-stretch gap-4">
                    <div className="col-span-5 flex min-h-0 flex-col border-b border-line pb-2">
                      {renderChartAsset(sentAsset, bundle)}
                    </div>
                    <div className="col-span-7 flex min-h-0 flex-col border-b border-line pb-2">
                      {brandCardList}
                    </div>
                  </div>
                );
              }
              return <div className="h-full min-h-0">{brandCardList}</div>;
            })()
          ) : slide.slide_type === "COMPETITOR_MARKETING_BRAND_DETAIL" && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              const evAsset = slide.visual_assets.find(
                (a) => a.asset_type === "MARKETING_BRAND_EVIDENCE"
              );
              const refImages = Array.isArray(evAsset?.metadata?.reference_images)
                ? (evAsset!.metadata!.reference_images as Array<Record<string, unknown>>)
                    .map((img) => ({
                      url: resolveMediaUrl(
                        bundle.project.id,
                        typeof img.local_path === "string" ? img.local_path : null
                      ),
                      caption: String(img.caption || ""),
                      channel: String(img.channel || ""),
                    }))
                    .filter((img): img is { url: string; caption: string; channel: string } => Boolean(img.url))
                    .slice(0, 2)
                : [];
              const headers = slide.table!.headers;
              const rows = slide.table!.rows.slice(0, 6);
              const tableNode = (
                <div className="flex h-full min-h-0 flex-col">
                  <div
                    className="grid shrink-0 border-b border-ink pb-2"
                    style={{ gridTemplateColumns: "152px 116px minmax(0, 1fr)" }}
                  >
                    <span className="px-3 text-[14px] font-semibold text-ink-subtle">
                      {headers[0] ?? "마케팅 영역"}
                    </span>
                    <span className="px-3 text-[14px] font-semibold text-ink-subtle">
                      {headers[1] ?? "등급"}
                    </span>
                    <span className="px-3 text-[14px] font-semibold text-ink-subtle">
                      {headers[2] ?? "대표 캠페인, 실행 사례 및 근거"}
                    </span>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col">
                    {rows.map((row, rIdx) => {
                      const axis = displayCellText(row[0]);
                      const grade = displayCellText(row[1]);
                      const detail = displayCellText(row[2]);
                      const isHigh = /4점|5점|최상|우수/.test(grade);
                      const ev = findEvidenceForText(`${axis} ${detail}`, slide, bundle);
                      const rowContent = (
                        <div
                          className="grid h-full items-center"
                          style={{ gridTemplateColumns: "152px 116px minmax(0, 1fr)" }}
                        >
                          <span className="break-keep px-3 text-[16px] font-semibold text-ink">
                            {axis}
                          </span>
                          <span
                            className={`px-3 text-[15px] font-semibold tabular-nums ${
                              isHigh ? "text-emphasis" : "text-ink-muted"
                            }`}
                          >
                            {grade}
                          </span>
                          <div className="break-keep whitespace-pre-line px-3 text-[16px] leading-snug text-ink">
                            {isEditMode
                              ? editable({
                                  value: detail,
                                  slotKey: `mktbrand.${rIdx}.2`,
                                  label: `${axis} 근거`,
                                  fontSize: 16,
                                  onCommit: (v) => commitTableCell(rIdx, 2, v),
                                })
                              : renderFormattedTableCell(detail, headers[2] ?? "")}
                          </div>
                        </div>
                      );
                      return (
                        <div
                          key={rIdx}
                          className="min-h-0 flex-1 border-b border-line last:border-b-0"
                        >
                          {ev ? (
                            <EvidenceHoverWrap
                              evidence={ev}
                              onSelectFact={onSelectFact}
                              className="h-full"
                            >
                              {rowContent}
                            </EvidenceHoverWrap>
                          ) : (
                            rowContent
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
              if (refImages.length === 0) {
                return tableNode;
              }
              return (
                <div className="grid h-full min-h-0 grid-cols-12 gap-5">
                  <div className="col-span-9 min-h-0">{tableNode}</div>
                  <div className="col-span-3 flex min-h-0 flex-col justify-between gap-3 border-l border-line pl-4">
                    <p className="shrink-0 text-[13px] font-semibold text-ink-subtle">
                      수집 근거 이미지
                    </p>
                    <div className="flex min-h-0 flex-1 flex-col gap-3">
                      {refImages.map((img, i) => (
                        <div key={i} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                          <div className="min-h-0 flex-1 overflow-hidden rounded-[8px] border border-line bg-surface">
                            <img
                              src={img.url}
                              alt={img.caption}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <p className="mt-1 truncate text-[12px] text-ink-muted">
                            {img.caption || img.channel}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (slide.slide_type === "TREND_BENCHMARK_CASE_DETAIL" || slide.slide_type === "AWARD_CASE_DETAIL") && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              const caseAsset = slide.visual_assets.find(
                (a) => a.asset_type === "TREND_CASE_DETAIL"
              );
              const meta = (caseAsset?.metadata ?? {}) as Record<string, unknown>;
              const campName = typeof meta.campaign_name === "string" ? meta.campaign_name.trim() : "";
              const targetCh = typeof meta.target_channel === "string" ? meta.target_channel.trim() : "";
              const refImages = Array.isArray(meta.reference_images)
                ? (meta.reference_images as Array<Record<string, unknown>>)
                    .map((img) => ({
                      url: resolveMediaUrl(
                        bundle.project.id,
                        typeof img.local_path === "string" ? img.local_path : null
                      ),
                      caption: String(img.caption || ""),
                      channel: String(img.channel || ""),
                    }))
                    .filter((img): img is { url: string; caption: string; channel: string } => Boolean(img.url))
                    .slice(0, 2)
                : [];
              // 광고제 수상작: 11개 항목을 5·6행으로 나눈 장표, 항목별 출처(item_sources)·케이스 필름 링크
              const isAward = slide.slide_type === "AWARD_CASE_DETAIL";
              const itemSources = (meta.item_sources ?? {}) as Record<string, unknown>;
              const caseFilmUrl = typeof meta.case_film_url === "string" ? meta.case_film_url : "";
              const sourceForLabel = (label: string): string | null => {
                if (!isAward) return null;
                const key = AWARD_CASE_ITEMS.find((it) => it.label === label.trim())?.key;
                const url = key ? itemSources[key] : null;
                return typeof url === "string" && url ? url : null;
              };
              const rows = slide.table!.rows.slice(0, isAward ? 6 : 4);
              const rowFont = isAward && rows.length > 5 ? 15 : 16;
              const detailPanel = (
                <div className="flex h-full min-h-0 flex-col">
                  {(campName || targetCh || caseFilmUrl) && (
                    <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2 text-[14px] font-semibold text-ink-muted">
                      {campName && <span className="text-ink">{campName}</span>}
                      {campName && targetCh && <span className="text-ink-subtle">|</span>}
                      {targetCh && <span className="min-w-0 truncate">{targetCh}</span>}
                      {caseFilmUrl && (
                        <a
                          href={caseFilmUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-auto inline-flex shrink-0 items-center gap-1 text-emphasis hover:underline"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          케이스 필름
                        </a>
                      )}
                    </div>
                  )}
                  <div className="flex min-h-0 flex-1 flex-col border-b border-line">
                    {rows.map((row, rIdx) => {
                      const label = displayCellText(row[0]);
                      const detail = displayCellText(row[1]);
                      const isApply = isAward
                        ? label.trim() === "Implication"
                        : rIdx === rows.length - 1 || label.includes("적용");
                      const rowSource = sourceForLabel(label);
                      const isMissing = isAward && detail.trim() === AWARD_NO_PUBLIC_DATA;
                      return (
                        <div
                          key={rIdx}
                          className={`grid min-h-0 flex-1 items-center gap-4 border-t ${isAward ? "py-2" : "py-2.5"} ${
                            isApply ? "border-emphasis" : "border-line"
                          }`}
                          style={{ gridTemplateColumns: isAward ? "184px minmax(0, 1fr) 16px" : "184px minmax(0, 1fr)" }}
                        >
                          <span
                            className={`break-keep font-semibold leading-snug ${
                              isApply ? "text-emphasis" : "text-ink"
                            }`}
                            style={{ fontSize: rowFont }}
                          >
                            {label}
                          </span>
                          <div
                            className={`break-keep whitespace-pre-line leading-[1.48] ${
                              isApply ? "font-medium text-ink" : isMissing ? "text-ink-subtle" : "text-ink"
                            }`}
                            style={{ fontSize: rowFont }}
                          >
                            {isEditMode
                              ? editable({
                                  value: detail,
                                  slotKey: `trendcase.${rIdx}.1`,
                                  label,
                                  fontSize: rowFont,
                                  onCommit: (v) => commitTableCell(rIdx, 1, v),
                                })
                              : renderFormattedTableCell(detail, label)}
                          </div>
                          {isAward && (
                            rowSource ? (
                              <a
                                href={rowSource}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`${label} 출처 열기`}
                                title={rowSource}
                                className="text-ink-subtle hover:text-ink"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            ) : (
                              <span />
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
              if (refImages.length === 0) {
                return detailPanel;
              }
              return (
                <div className="grid h-full min-h-0 grid-cols-12 gap-5">
                  <div className="col-span-8 min-h-0">{detailPanel}</div>
                  <div className="col-span-4 flex min-h-0 flex-col justify-between gap-2.5 border-l border-line pl-4">
                    <p className="shrink-0 text-[13px] font-semibold text-ink-subtle">
                      사례 참고 이미지
                    </p>
                    <div className="flex min-h-0 flex-1 flex-col gap-3">
                      {refImages.map((img, i) => (
                        <div key={i} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                          <div className="min-h-0 flex-1 overflow-hidden rounded-[8px] border border-line bg-surface">
                            <img
                              src={img.url}
                              alt={img.caption}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <p className="mt-1 truncate text-[12px] text-ink-muted">
                            {img.caption || img.channel}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : slide.slide_type === "OWN_SENTIMENT_DEEP_DIVE" && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              const headers = slide.table!.headers;
              const rows = slide.table!.rows.slice(0, 6);
              return (
                <div className="flex h-full min-h-0 flex-col">
                  <div
                    className="grid shrink-0 border-b border-ink pb-2"
                    style={{ gridTemplateColumns: "80px 156px minmax(0, 1.8fr) minmax(0, 1.1fr)" }}
                  >
                    {headers.slice(0, 4).map((h, i) => (
                      <span key={i} className="px-3 text-[14px] font-semibold text-ink-subtle">
                        {h}
                      </span>
                    ))}
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col">
                    {rows.map((row, rIdx) => {
                      const polarity = displayCellText(row[0]);
                      const factor = displayCellText(row[1]);
                      const reason = displayCellText(row[2]);
                      const note = displayCellText(row[3]);
                      const isNeg = /부정|불만|이탈|우려/.test(polarity);
                      const ev = findEvidenceForText(`${factor} ${reason} ${note}`, slide, bundle);
                      const inner = (
                        <div
                          className="grid h-full items-center"
                          style={{ gridTemplateColumns: "80px 156px minmax(0, 1.8fr) minmax(0, 1.1fr)" }}
                        >
                          <span
                            className={`px-3 text-[15px] font-semibold ${
                              isNeg ? "text-negative" : "text-ink"
                            }`}
                          >
                            {polarity}
                          </span>
                          <span className="break-keep px-3 text-[16px] font-semibold text-ink">
                            {factor}
                          </span>
                          <div className="break-keep whitespace-pre-line px-3 text-[16px] leading-snug text-ink">
                            {isEditMode
                              ? editable({
                                  value: reason,
                                  slotKey: `ownsent.${rIdx}.2`,
                                  label: `${factor} 이유`,
                                  fontSize: 16,
                                  onCommit: (v) => commitTableCell(rIdx, 2, v),
                                })
                              : renderFormattedTableCell(reason, headers[2] ?? "")}
                          </div>
                          <div className="break-keep whitespace-pre-line px-3 text-[15px] leading-snug text-ink-muted">
                            {renderFormattedTableCell(note, headers[3] ?? "")}
                          </div>
                        </div>
                      );
                      return (
                        <div
                          key={rIdx}
                          className="min-h-0 flex-1 border-b border-line last:border-b-0"
                        >
                          {ev ? (
                            <EvidenceHoverWrap
                              evidence={ev}
                              onSelectFact={onSelectFact}
                              className="h-full"
                            >
                              {inner}
                            </EvidenceHoverWrap>
                          ) : (
                            inner
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          ) : isCompDetail && hasTable && slide.table && slide.table.rows.length > 0 ? (
            (() => {
              // 경쟁사 1:1 비교표 — 비교 항목마다 한 줄(항목 | 경쟁사 현황 | 자사 대비 의미), 본문 높이를 고르게 나눠 채운다.
              const headers = slide.table!.headers;
              const rows = slide.table!.rows.slice(0, 6);
              const nCols = Math.max(headers.length, ...rows.map((r) => r.length), 2);
              const gridCols = { gridTemplateColumns: `minmax(150px, 0.8fr) repeat(${nCols - 1}, minmax(0, 2fr))` };
              return (
                <div className="flex h-full min-h-0 flex-col">
                  <div className="grid shrink-0 border-b border-ink pb-2" style={gridCols}>
                    {Array.from({ length: nCols }, (_, c) => (
                      <span key={c} className="px-4 text-[14px] font-semibold text-ink-subtle">
                        {headers[c] ?? ""}
                      </span>
                    ))}
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col">
                    {rows.map((row, rIdx) => (
                      <div
                        key={rIdx}
                        className="grid min-h-0 flex-1 items-center border-b border-line last:border-b-0"
                        style={gridCols}
                      >
                        {Array.from({ length: nCols }, (_, c) => {
                          const val = displayCellText(row[c]);
                          if (c === 0) {
                            return (
                              <div key={c} className="flex items-center gap-3 px-4">
                                {editable({
                                  as: "p",
                                  value: val,
                                  slotKey: `comp.${rIdx}.0`,
                                  label: `비교 항목 ${rIdx + 1}`,
                                  fontSize: 18,
                                  singleLine: true,
                                  onCommit: (v) => commitTableCell(rIdx, 0, v),
                                  className: "break-keep text-[18px] font-semibold text-ink",
                                })}
                              </div>
                            );
                          }
                          const isCompetitor = c === 1;
                          return (
                            <div
                              key={c}
                              className={`break-keep whitespace-pre-line px-4 text-[17px] leading-snug tabular-nums ${
                                isCompetitor ? "font-semibold text-ink" : "text-ink-muted"
                              }`}
                            >
                              {isEditMode
                                ? editable({
                                    value: val,
                                    slotKey: `comp.${rIdx}.${c}`,
                                    label: `비교 항목 ${rIdx + 1} ${headers[c] ?? ""}`,
                                    fontSize: 17,
                                    onCommit: (v) => commitTableCell(rIdx, c, v),
                                  })
                                : renderFormattedTableCell(val, headers[c] ?? "")}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()
          ) : hasChart && hasTable && slide.table ? (
            <div className="grid h-full grid-cols-12 items-stretch gap-4">
              <div className="col-span-6 flex min-h-0 flex-col border-b border-line pb-2">
                {renderChartAsset(chartAssets[0], bundle)}
              </div>
              <div className="col-span-6 flex min-h-0 flex-col border-b border-line pb-2">
                {renderTable(slide.table)}
              </div>
            </div>
          ) : hasChart ? (
            <div className="flex h-full min-h-0 flex-col border-b border-line pb-2">
              {renderChartAsset(chartAssets[0], bundle)}
            </div>
          ) : hasTable && slide.table ? (
            <div className="h-full min-h-0">{renderTable(slide.table)}</div>
          ) : (
            <div className="flex h-full flex-col justify-evenly border-t border-ink pt-2">
              {slide.bullets.map((b, i) => renderBulletCard(b, i, "full"))}
            </div>
          )}
        </div>

        {/* UX 1-② & 1-⑤: Fixed 15% Bottom 3-Column Insight Strip ('핵심 발견' 3단 + Bridge, 라벨·번호 없이) */}
        {showBottomInsightStrip && (
          <div className="shrink-0 border-t border-line py-2.5">
            <div className="flex items-center">
              <div
                className={`grid min-w-0 flex-1 items-start gap-6 ${
                  Math.min(slide.bullets.length, 3) === 1
                    ? "grid-cols-1"
                    : Math.min(slide.bullets.length, 3) === 2
                      ? "grid-cols-2"
                      : "grid-cols-3"
                }`}
              >
                {slide.bullets.slice(0, 3).map((b, i) => {
                  const isBridge =
                    b.source_name === "파트 연결 안내" || /PART\s*[1-5]/.test(b.claim);
                  const bKey = `bullet.${i}.claim`;
                  const bEv = findEvidenceForText(b.claim, slide, bundle);
                  return (
                    <EvidenceHoverWrap
                      key={i}
                      evidence={bEv}
                      disabled={isActivelyEditing}
                      onSelectFact={onSelectFact}
                      className="min-w-0"
                    >
                      <div className="flex items-start">
                        <div className="min-w-0 flex-1">
                          <EditableText
                            as="p"
                            value={isBridge && !isEditMode ? `→ ${b.claim}` : b.claim}
                            slotKey={bKey}
                            label={`핵심 발견 ${i + 1}`}
                            defaultFontSize={17}
                            isEditMode={isEditMode}
                            selectedSlotKey={selectedSlotKey}
                            styleOverride={styleMap[bKey]}
                            onSelectSlot={onSelectSlot}
                            onEditingChange={setIsActivelyEditing}
                            onCommit={(val) => {
                              const cleaned = val.replace(/^→\s*/, "");
                              const next = slide.bullets.map((item, bi) =>
                                bi === i ? { ...item, claim: cleaned } : item
                              );
                              onPatchSlide?.({ bullets: next });
                            }}
                            className="break-keep text-[17px] font-semibold leading-[24px] text-ink"
                          />
                          {!isBridge && b.source_url && isHttpUrl(b.source_url) && (
                            <a
                              href={b.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title={`원문 열기: ${b.source_url}`}
                              className="mt-0.5 block truncate text-[11px] text-ink-subtle underline decoration-line underline-offset-2 hover:text-ink"
                            >
                              출처: {sourceLinkLabel(b.source_name, b.source_url)} ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </EvidenceHoverWrap>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footnote Bar */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-t border-line pt-2 text-[12px] text-ink-muted">
          <EditableText
            value={
              slide.footnote ??
              `출처: ${bundle.project.brand_name} 팩트북 수집 자료 (${bundle.project.period_start} ~ ${bundle.project.period_end})`
            }
            slotKey="footnote"
            label="하단 출처"
            defaultFontSize={12.5}
            isEditMode={isEditMode}
            selectedSlotKey={selectedSlotKey}
            styleOverride={styleMap.footnote}
            onSelectSlot={onSelectSlot}
            onEditingChange={setIsActivelyEditing}
            singleLine
            onCommit={(val) => onPatchSlide?.({ footnote: val })}
            className="min-w-0 flex-1 break-keep"
          />
          <span className="shrink-0 tabular-nums">
            PTKOREA | {bundle.project.brand_name}
          </span>
        </div>
      </div>
    </SlideStage>
  );
}
