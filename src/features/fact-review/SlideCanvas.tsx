"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  DataLabSosBarChart,
  DataLabTrendChart,
  HorizontalDataBarChart,
  MarketingHeatmapChart,
  PressBrandCompareChart,
  PressMonthlyChart,
  PriceDiscountChart,
  VocSentimentChart,
} from "@/components/visuals/FactbookCharts";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { resolveMediaUrl } from "@/lib/api";
import {
  SECTION_LABELS,
  type ProjectBundle,
  type SlideDraft,
  type SlideReviewStatus,
  type SlideVisualAsset,
} from "@/lib/types";

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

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

function isHttpUrl(text: string): boolean {
  const t = text.trim();
  return t.startsWith("http://") || t.startsWith("https://");
}

function SlideStage({ children }: { children: React.ReactNode }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.75);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth <= 0) return;
      const wScale = clientWidth / LOGICAL_WIDTH;
      const hScale = clientHeight > 80 ? clientHeight / LOGICAL_HEIGHT : wScale;
      const next = Math.max(0.28, Math.min(wScale, hScale, 1.35));
      setScale(next);
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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
        className="relative shrink-0 overflow-hidden rounded-[10px] shadow-[0_10px_32px_-8px_rgba(17,17,17,0.16)]"
      >
        <div
          style={{
            width: `${LOGICAL_WIDTH}px`,
            height: `${LOGICAL_HEIGHT}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function renderChartAsset(asset: SlideVisualAsset, bundle: ProjectBundle) {
  return (
    <div className="flex h-full flex-col justify-between bg-white py-1">
      <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
        <span className="truncate text-[13px] font-bold text-[#111111]">
          {asset.title}
        </span>
        {asset.annotation_text && (
          <span className="shrink-0 text-[12px] font-semibold text-[#E9501F]">
            {asset.annotation_text}
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 flex items-center">
        <div className="w-full">
          {asset.asset_type === "DATALAB_TREND_CHART" && (
            <DataLabTrendChart seriesList={bundle.datalab} metricType="SEARCH_TREND" compact />
          )}

          {asset.asset_type === "DATALAB_SOS_BAR" && (
            <DataLabSosBarChart seriesList={bundle.datalab} metricType="ALL" compact />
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
            />
          )}

          {asset.asset_type === "MARKETING_HEATMAP" && (
            <MarketingHeatmapChart
              brands={(asset.metadata?.brands as string[]) ?? []}
              rows={
                (asset.metadata?.rows as Array<{
                  axis: string;
                  scores: Array<{ brand: string; score: number }>;
                }>) ?? []
              }
            />
          )}

          {asset.asset_type === "CONSUMER_KBF_CHART" && (
            <VocSentimentChart
              positive={Number(asset.metadata?.positive ?? 60)}
              negative={Number(asset.metadata?.negative ?? 22)}
              neutral={Number(asset.metadata?.neutral ?? 18)}
              compact
            />
          )}
        </div>
      </div>

      {asset.caption && (
        <p className="mt-1.5 shrink-0 truncate text-[12px] text-[#737373]">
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
  onSelectFact,
  onSelectSlide,
}: {
  slide: SlideDraft;
  bundle: ProjectBundle;
  compact?: boolean;
  onSelectFact?: (factId: string) => void;
  onSelectSlide?: (slideId: string) => void;
}) {
  void onSelectFact;
  const statusBadge = getSlideStatusBadge(slide.review_status);

  const collabLabel = `${bundle.project.brand_name} 협업`;
  const snsAssets = slide.visual_assets.filter((a) => a.asset_type === "SNS_TOP5_CARD");
  const chartAssets = slide.visual_assets.filter((a) => a.asset_type !== "SNS_TOP5_CARD");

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
      return bundle.sns_top_posts
        .filter((p) => p.owner_type === "OWN" && p.brand_label !== collabLabel)
        .slice(0, 5);
    }
    if (slide.slide_type === "COMPETITOR_SNS_TOP5") {
      return bundle.sns_top_posts
        .filter((p) => p.owner_type === "COMPETITOR" && p.brand_label !== collabLabel)
        .slice(0, 5);
    }
    return [];
  }, [bundle.sns_top_posts, collabLabel, slide.slide_type]);

  const isCover = slide.slide_type === "COVER";
  const isDivider = slide.slide_type === "SECTION_DIVIDER";
  const isIndex = slide.slide_type === "INDEX";

  // Compact OverviewGrid thumbnail variants (already 16:9)
  if (compact) {
    if (isCover) {
      return (
        <div className="relative flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border border-[#262626] bg-[#111111] p-4 text-left text-white shadow-[0_2px_8px_rgba(17,17,17,0.2)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#E9501F]" />
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-[#E9501F] px-2 py-0.5 text-[11px] font-bold text-white">
                COVER · 표지
              </span>
              <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
            </div>
            <h4 className="line-clamp-2 text-[14px] font-extrabold leading-snug text-white">
              {slide.title}
            </h4>
            <p className="line-clamp-1 text-[12px] text-[#D4D4D4]">{slide.headcopy}</p>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-1.5 text-[11px] text-[#A3A3A3] tabular-nums">
            <span>{bundle.project.brand_name}</span>
            <span>{bundle.project.period_start} ~ {bundle.project.period_end}</span>
          </div>
        </div>
      );
    }

    if (isIndex) {
      const partRows = slide.table?.rows ?? [];
      return (
        <div className="relative flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border border-[#E5E5E5] bg-white p-4 text-left shadow-[0_1px_3px_rgba(17,17,17,0.04)]">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E9501F]" />
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[18px] font-extrabold tracking-tight text-[#111111]">
                INDEX
              </p>
              <div className="mt-1 h-0.5 w-6 bg-[#E9501F]" />
            </div>
            <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
          </div>
          <div className="space-y-0.5 border-t border-[#EAEAEA] pt-1.5 text-[11px] text-[#4A4A4A]">
            {partRows.slice(0, 4).map((r, i) => (
              <div key={i} className="flex items-center justify-between gap-2 truncate">
                <span className="truncate font-medium text-[#111111]">
                  <span className="mr-1.5 font-mono font-bold text-[#E9501F]">
                    {String(i).padStart(2, "0")}
                  </span>
                  {r[1]}
                </span>
                <span className="shrink-0 font-mono text-[#8C8C8C]">{r[3]}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (isDivider) {
      return (
        <div className="relative flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border border-[#262626] bg-[#111111] p-4 text-left text-white shadow-[0_2px_8px_rgba(17,17,17,0.18)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#E9501F]" />
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-[#E9501F] px-2 py-0.5 text-[12px] font-bold text-white">
                {SECTION_LABELS[slide.section_code]}
              </span>
              <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
            </div>
            <h4 className="line-clamp-2 text-[14px] font-extrabold leading-snug text-white">
              {slide.title}
            </h4>
            <p className="line-clamp-2 text-[12px] text-[#D4D4D4]">
              {slide.headcopy}
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-1.5 text-[12px] text-[#A3A3A3] tabular-nums">
            <span>섹션 구분</span>
            <span>{String(slide.slide_order).padStart(2, "0")}</span>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-[8px] border bg-white p-3.5 text-left shadow-[0_1px_3px_rgba(17,17,17,0.03)] ${
          isIndex ? "border-[#E9501F]/60 bg-[#FFFCFA]" : "border-[#E5E5E5]"
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold tracking-wide text-[#E9501F]">
              {isIndex ? "INDEX 목차" : SECTION_LABELS[slide.section_code]}
            </span>
            <StatusBadge tone={statusBadge.tone}>{statusBadge.label}</StatusBadge>
          </div>
          <h4 className="line-clamp-2 text-[13px] font-bold leading-snug text-[#111111]">
            {slide.title}
          </h4>
          <p className="line-clamp-2 border-l-2 border-[#111111] pl-2 text-[12px] text-[#4A4A4A]">
            {slide.headcopy}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-[#E5E5E5] pt-1.5 text-[12px] text-[#8C8C8C] tabular-nums">
          <span>
            KPI {slide.kpi_cards.length} · 근거 {slide.bullets.length}
          </span>
          {slide.qc_flag && (
            <span className="font-semibold text-[#C26B00]">{slide.qc_flag}</span>
          )}
        </div>
      </div>
    );
  }

  // Dedicated Dark COVER 16:9 Canvas (1280x720)
  if (isCover) {
    return (
      <SlideStage>
        <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-[#262626] bg-[#111111] px-14 py-12 text-white">
          <div className="absolute inset-x-0 top-0 h-[6px] bg-[#E9501F]" />

          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold tracking-[0.18em] text-[#E9501F]">
              DIVISION 4 · FACTBOOK REPORT &nbsp;|&nbsp; {bundle.project.industry_category}
            </span>
          </div>

          <div className="my-auto border-l-[6px] border-[#E9501F] pl-8">
            <h1 className="max-w-4xl text-[46px] font-extrabold leading-[1.18] tracking-tight text-white break-keep">
              {slide.title}
            </h1>
            <p className="mt-5 text-[22px] font-semibold text-[#E5E5E5] break-keep">
              {slide.headcopy}
            </p>
            <p className="mt-4 text-[15px] text-[#A3A3A3] tabular-nums">
              조사 기간: {bundle.project.period_start} ~ {bundle.project.period_end}
              <span className="mx-3 text-[#404040]">|</span>
              총 {bundle.slides.length}p
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-white/15 pt-4 text-[13px] text-[#A3A3A3]">
            <span>{slide.footnote ?? `PTKOREA Division 4 · ${bundle.project.brand_name}`}</span>
            <span className="font-mono tracking-wider">16:9 WIDESCREEN</span>
          </div>
        </div>
      </SlideStage>
    );
  }

  // Dedicated Minimal Swiss Editorial INDEX 16:9 Canvas (1280x720)
  if (isIndex) {
    const rows = slide.table?.rows ?? [];
    const sectionOrderList = [
      "0_OVERVIEW",
      "1_OWN",
      "2_MARKET",
      "3_COMPETITOR",
      "4_CONSUMER",
      "5_SUMMARY_CONCLUSION",
    ] as const;

    return (
      <SlideStage>
        <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-[#E5E5E5] bg-white px-14 py-11 text-[#111111]">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E9501F]" />

          <div className="my-auto grid grid-cols-[340px_1fr] items-start gap-12">
            {/* Left Minimal Anchor */}
            <div className="pt-2">
              <h2 className="text-[48px] font-extrabold leading-none tracking-tight text-[#111111]">
                INDEX
              </h2>
              <div className="mt-4 h-1 w-12 bg-[#E9501F]" />
              <p className="mt-5 text-[15px] font-bold text-[#111111]">
                {bundle.project.brand_name} · {bundle.project.product_name}
              </p>
              <p className="mt-1.5 text-[13px] font-medium text-[#737373] tabular-nums">
                {slide.headcopy}
              </p>
            </div>

            {/* Right Clean Hairline List */}
            <div className="divide-y divide-[#EAEAEA] border-y border-[#EAEAEA]">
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

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!targetSlide || !onSelectSlide}
                    onClick={() => targetSlide && onSelectSlide?.(targetSlide.id)}
                    className={`flex w-full items-center justify-between gap-6 py-4 text-left transition-colors ${
                      targetSlide && onSelectSlide
                        ? "hover:bg-[#FAFAFA] cursor-pointer px-2 -mx-2 rounded-[6px]"
                        : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-5">
                      <span className="w-8 shrink-0 font-mono text-[17px] font-extrabold text-[#E9501F] tabular-nums">
                        {numCode}
                      </span>
                      <span className="truncate text-[17px] font-bold text-[#111111]">
                        {areaLabel}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className="font-mono text-[13px] font-bold text-[#111111]">
                        {pageLabel}
                      </span>
                      {countLabel && (
                        <span className="w-10 text-right text-[12px] text-[#8C8C8C]">
                          {countLabel}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#E5E5E5] pt-3 text-[12px] text-[#737373]">
            <span>
              {slide.footnote ??
                `${bundle.project.brand_name} · ${bundle.project.product_name} (${bundle.project.period_start} ~ ${bundle.project.period_end})`}
            </span>
            <span className="font-mono tabular-nums">
              {String(slide.slide_order).padStart(2, "0")} / {String(bundle.slides.length).padStart(2, "0")}
            </span>
          </div>
        </div>
      </SlideStage>
    );
  }

  // Dedicated Dark SECTION_DIVIDER 16:9 Canvas (1280x720)
  if (isDivider) {
    return (
      <SlideStage>
        <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-[#262626] bg-[#111111] px-10 py-8 text-white">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-[#E9501F]" />

          <div className="flex shrink-0 items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[12px] font-semibold">
              <span className="font-mono text-[#E9501F]">
                {String(slide.slide_order).padStart(2, "0")}
              </span>
              <span className="text-[#404040]">|</span>
              <span className="text-[#D4D4D4]">
                {bundle.project.brand_name} · {bundle.project.product_name}
              </span>
            </div>
            <span className="font-mono text-[12px] text-[#737373] tabular-nums">
              {String(slide.slide_order).padStart(2, "0")} / {String(bundle.slides.length).padStart(2, "0")}
            </span>
          </div>

          <div className="my-4 space-y-4 border-l-4 border-[#E9501F] pl-7">
            <p className="text-[14px] font-bold tracking-widest text-[#E9501F]">
              {SECTION_LABELS[slide.section_code]}
            </p>
            <h2 className="text-[34px] font-extrabold leading-tight tracking-tight text-white">
              {slide.title}
            </h2>
            <p className="max-w-4xl text-[17px] font-medium leading-relaxed text-[#E5E5E5]">
              {slide.headcopy}
            </p>
          </div>

          <div className="shrink-0 space-y-3.5">
            {slide.kpi_cards.length > 0 && (
              <div className="grid grid-cols-3 gap-4">
                {slide.kpi_cards.slice(0, 3).map((kpi, idx) => (
                  <div
                    key={`${kpi.label}-${idx}`}
                    className="rounded-[8px] border border-white/15 bg-white/5 px-5 py-3.5"
                  >
                    <p className="text-[12px] font-medium text-[#A3A3A3]">{kpi.label}</p>
                    <div className="mt-1 flex items-baseline gap-2.5">
                      <span className="whitespace-nowrap text-[24px] font-extrabold tabular-nums text-white">
                        {kpi.value}
                      </span>
                      {kpi.delta && (
                        <span className="truncate text-[12px] font-semibold text-[#F48A66]">
                          {kpi.delta}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {slide.bullets.length > 0 && (
              <div className="grid grid-cols-3 gap-3.5">
                {slide.bullets.slice(0, 3).map((b, idx) => (
                  <div
                    key={idx}
                    className="rounded-[8px] border border-white/10 bg-[#1C1C1C] px-4 py-3 text-[13px] leading-snug text-[#E5E5E5]"
                  >
                    {b.claim}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-white/15 pt-3 text-[12px] text-[#A3A3A3]">
            <span>{slide.footnote ?? "PTKOREA Division 4 Factbook"}</span>
            <span className="font-mono">DIVISION 4 · 16:9 WIDESCREEN</span>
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
  const isTableOnlyWithBullets =
    hasTable && !hasChart && !hasSns && !isAsIsToBe && slide.bullets.length > 0;
  // 차트 장표만 하단 인사이트 스트립 사용 (SNS TOP 5는 상단 인사이트 + 하단 근거 스트립 구조)
  const showBottomInsightStrip =
    slide.bullets.length > 0 && hasChart && !hasSns && !isAsIsToBe && !isTableOnlyWithBullets;

  const renderTable = (tbl: NonNullable<SlideDraft["table"]>) => {
    const compactRows = tbl.rows.length <= 4;
    return (
      <div className="max-h-full overflow-auto border-t-2 border-b border-[#111111] border-b-[#EAEAEA] bg-white">
        <table className={`w-full text-left ${compactRows ? "text-[13px]" : "text-[12.5px]"}`}>
          <thead className="sticky top-0 z-10 border-b border-[#D4D4D4] bg-[#F5F5F5] text-[#111111]">
            <tr>
              {tbl.headers.map((header, idx) => (
                <th
                  key={idx}
                  className={`whitespace-nowrap px-3.5 ${compactRows ? "py-2.5" : "py-2"} font-bold`}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {tbl.rows.map((row, rIdx) => (
              <tr key={rIdx} className={rIdx % 2 === 1 ? "bg-[#FAFAFA]" : "bg-white"}>
                {row.map((cell, cIdx) => {
                  const trimmed = String(cell ?? "").trim();
                  const headerName = tbl.headers[cIdx] ?? "";
                  const isPagePillCol = isIndex && headerName.includes("페이지");

                  return (
                    <td
                      key={cIdx}
                      className={`break-keep px-3.5 ${compactRows ? "py-3 leading-relaxed" : "py-2 leading-snug"} ${
                        cIdx === 0
                          ? `${trimmed.length <= 16 ? "whitespace-nowrap " : ""}font-semibold text-[#111111]`
                          : "text-[#4A4A4A]"
                      }`}
                    >
                      {isHttpUrl(trimmed) ? (
                        isAppendix ? (
                          <a
                            href={trimmed}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center whitespace-nowrap font-semibold text-[#E9501F] underline decoration-[#E9501F]/40 underline-offset-2 hover:text-[#111111]"
                          >
                            {formatUrlHost(trimmed)} ↗
                          </a>
                        ) : (
                          <span className="whitespace-nowrap text-[#4A4A4A]">
                            {formatUrlHost(trimmed)}
                          </span>
                        )
                      ) : isPagePillCol ? (
                        <span className="whitespace-nowrap font-mono text-[12px] font-bold text-[#E9501F]">
                          {trimmed}
                        </span>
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
    );
  };

  const renderBulletCard = (
    bullet: SlideDraft["bullets"][number],
    idx: number,
    compactMode = false
  ) => (
    <div
      key={idx}
      className={`flex flex-col justify-start border-b border-[#EAEAEA] last:border-b-0 ${
        compactMode ? "py-1" : "py-2.5"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0 font-mono text-[12px] font-extrabold text-[#E9501F] tabular-nums">
          {String(idx + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0 space-y-0.5">
          <p
            className={`break-keep font-semibold text-[#111111] ${
              compactMode ? "text-[12px] leading-[1.42]" : "text-[13px] leading-[1.48]"
            }`}
          >
            {bullet.claim}
          </p>
          {bullet.evidence_quote &&
            !bullet.claim.includes(bullet.evidence_quote) && (
              <p className="break-keep text-[12px] leading-snug text-[#737373]">
                {bullet.evidence_quote}
              </p>
            )}
        </div>
      </div>
    </div>
  );

  // Main 16:9 (1280 x 720) Horizontal Slide Frame
  return (
    <SlideStage>
      <div className="relative flex h-[720px] w-[1280px] flex-col justify-between overflow-hidden border border-[#E5E5E5] bg-white px-7 py-5">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E9501F]" />

        {/* Top Slide Header — 3-Second Rule Visual Hierarchy (Breadcrumb small -> Action Title HERO) */}
        <div className="shrink-0 space-y-1.5 border-b border-[#EAEAEA] pb-2.5">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-bold text-[#E9501F]">
                {isIndex ? "00. INDEX" : SECTION_LABELS[slide.section_code]}
              </span>
              <span className="text-[#D4D4D4]">·</span>
              <span className="truncate font-medium text-[#737373]">
                {slide.title}
              </span>
            </div>
            <span className="shrink-0 font-mono font-bold text-[#8C8C8C] tabular-nums">
              {String(slide.slide_order).padStart(2, "0")} / {String(bundle.slides.length).padStart(2, "0")}
            </span>
          </div>

          <h2
            className={`break-keep font-extrabold tracking-tight text-[#111111] ${
              slide.headcopy.length <= 52
                ? "text-[21px] leading-[1.28]"
                : "text-[18.5px] leading-[1.32]"
            }`}
          >
            {slide.headcopy}
          </h2>
        </div>

        {/* Optional Minimalist KPI Strip */}
        {slide.kpi_cards.length > 0 && !hasSns && (
          <div
            className={`mt-2.5 grid shrink-0 gap-5 ${
              slide.kpi_cards.length === 1
                ? "grid-cols-1"
                : slide.kpi_cards.length === 2
                  ? "grid-cols-2"
                  : slide.kpi_cards.length === 3
                    ? "grid-cols-3"
                    : "grid-cols-4"
            }`}
          >
            {slide.kpi_cards.slice(0, 4).map((kpi, idx) => (
              <div
                key={`${kpi.label}-${idx}`}
                className={`border-t-2 pt-2 ${
                  idx === 0 ? "border-[#E9501F]" : "border-[#111111]"
                }`}
              >
                <p className="truncate text-[12px] font-semibold text-[#737373]">
                  {kpi.label}
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    className={`whitespace-nowrap text-[20px] font-extrabold tracking-tight tabular-nums ${
                      idx === 0 ? "text-[#E9501F]" : "text-[#111111]"
                    }`}
                  >
                    {kpi.value}
                  </span>
                  {kpi.delta && (
                    <span
                      className={`truncate text-[12px] font-semibold tabular-nums ${
                        kpi.delta.startsWith("-") ? "text-[#DC2626]" : "text-[#1F8A5B]"
                      }`}
                    >
                      {kpi.delta}
                    </span>
                  )}
                </div>
                {kpi.basis && (
                  <p className="truncate text-[12px] text-[#8C8C8C]">{kpi.basis}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Middle Main Body Band (Strict Horizontal Fit) */}
        <div className="my-2.5 min-h-0 flex-1 overflow-hidden">
          {hasSns ? (
            <div className="flex h-full flex-col justify-between gap-3">
              {/* Top Hero Insights for SNS TOP 5 (Why viral + common pattern) */}
              {slide.bullets.length > 0 && (
                <div className="grid shrink-0 grid-cols-3 gap-5 border-b border-[#EAEAEA] pb-3">
                  {slide.bullets.slice(0, 3).map((b, i) => (
                    <div
                      key={i}
                      className={`border-t-2 pt-2 ${
                        i === 0 ? "border-[#E9501F]" : "border-[#111111]"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="shrink-0 font-mono text-[12px] font-extrabold text-[#E9501F] tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <p className="break-keep text-[12.5px] font-bold leading-snug text-[#111111]">
                          {b.claim}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Bottom Clean 5-Column Visual Proof Strip (No boxes, no icons, no inline links) */}
              <div
                className={`grid min-h-0 flex-1 gap-4 ${
                  snsAssets.length >= 4
                    ? "grid-cols-5"
                    : snsAssets.length === 3
                      ? "grid-cols-3"
                      : "grid-cols-2"
                }`}
              >
                {snsAssets.slice(0, 5).map((asset, idx) => {
                  const matchedPost = snsPostsForSlide[idx];
                  const thumbUrl = asset.local_path
                    ? resolveMediaUrl(bundle.project.id, asset.local_path)
                    : matchedPost?.media_url;
                  return (
                    <div
                      key={`${asset.title}-${idx}`}
                      className={`flex min-h-0 flex-col border-t-2 pt-2 ${
                        idx === 0 ? "border-[#E9501F]" : "border-[#D4D4D4]"
                      }`}
                    >
                      <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1 text-[12px] font-bold">
                        <span
                          className={`truncate ${
                            idx === 0 ? "text-[#E9501F]" : "text-[#111111]"
                          }`}
                        >
                          {asset.title}
                        </span>
                        {Boolean(asset.metadata?.is_collab) && (
                          <span className="shrink-0 text-[11px] font-semibold text-[#737373]">
                            협업
                          </span>
                        )}
                      </div>
                      <div className="h-[156px] shrink-0 overflow-hidden bg-[#F7F7F7]">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={asset.title}
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[12px] text-[#8C8C8C]">
                            썸네일 미제공
                          </div>
                        )}
                      </div>
                      <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-hidden">
                        <p className="text-[12px] font-bold leading-tight text-[#111111] tabular-nums">
                          {asset.caption}
                        </p>
                        {asset.annotation_text && (
                          <p className="break-keep text-[12px] leading-snug text-[#4A4A4A]">
                            {asset.annotation_text}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : isAsIsToBe && slide.as_is_to_be ? (
            <div className="grid h-full grid-cols-3 divide-x divide-[#EAEAEA]">
              <div className="flex flex-col border-t-[3px] border-t-[#737373] pr-5 pt-3">
                <span className="shrink-0 text-[13px] font-bold text-[#4A4A4A]">
                  AS-IS (현재 진단)
                </span>
                <ul className="mt-3 space-y-3 overflow-auto">
                  {slide.as_is_to_be.as_is_points.map((pt, idx) => (
                    <li key={idx} className="break-keep text-[13px] leading-relaxed text-[#111111]">
                      {idx + 1}. {pt}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col border-t-[3px] border-t-[#E9501F] px-5 pt-3">
                <span className="shrink-0 text-[13px] font-bold text-[#E9501F]">
                  KEY ISSUE (핵심 과제)
                </span>
                <ul className="mt-3 space-y-3 overflow-auto">
                  {slide.as_is_to_be.key_issues.map((pt, idx) => (
                    <li key={idx} className="break-keep text-[13px] font-medium leading-relaxed text-[#111111]">
                      {idx + 1}. {pt}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col border-t-[3px] border-t-[#111111] pl-5 pt-3">
                <span className="shrink-0 text-[13px] font-bold text-[#111111]">
                  TO-BE (전략 방향)
                </span>
                <ul className="mt-3 space-y-3 overflow-auto">
                  {slide.as_is_to_be.to_be_directions.map((pt, idx) => (
                    <li key={idx} className="break-keep text-[13px] font-semibold leading-relaxed text-[#111111]">
                      {idx + 1}. {pt}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : hasChart && hasTable && slide.table ? (
            <div className="grid h-full grid-cols-12 gap-4">
              <div className="col-span-6 min-h-0">
                {renderChartAsset(chartAssets[0], bundle)}
              </div>
              <div className="col-span-6 min-h-0">{renderTable(slide.table)}</div>
            </div>
          ) : hasChart ? (
            <div className="grid h-full grid-cols-12 gap-4">
              <div className={slide.bullets.length > 0 ? "col-span-7 min-h-0" : "col-span-12 min-h-0"}>
                {renderChartAsset(chartAssets[0], bundle)}
              </div>
              {slide.bullets.length > 0 && (
                <div className="col-span-5 flex min-h-0 flex-col justify-center overflow-auto border-t-2 border-[#111111] pt-2">
                  {slide.bullets.slice(0, 3).map((b, i) => renderBulletCard(b, i))}
                </div>
              )}
            </div>
          ) : isTableOnlyWithBullets && slide.table ? (
            <div className="grid h-full grid-cols-12 gap-5">
              <div className="col-span-7 min-h-0 flex flex-col justify-start">
                {renderTable(slide.table)}
              </div>
              <div className="col-span-5 flex min-h-0 flex-col overflow-auto border-t-2 border-[#111111] pt-2.5">
                <div className="mb-1 flex shrink-0 items-center justify-between">
                  <span className="text-[12px] font-extrabold text-[#E9501F]">
                    핵심 인사이트
                  </span>
                </div>
                <div className="flex flex-col">
                  {slide.bullets.slice(0, 4).map((b, i) => renderBulletCard(b, i))}
                </div>
              </div>
            </div>
          ) : hasTable && slide.table ? (
            <div className="h-full min-h-0">{renderTable(slide.table)}</div>
          ) : (
            <div className="flex h-full flex-col justify-start overflow-auto border-t-2 border-[#111111] pt-2">
              {slide.bullets.map((b, i) => renderBulletCard(b, i))}
            </div>
          )}
        </div>

        {/* Bottom Borderless 3-Column '핵심 인사이트' Strip */}
        {showBottomInsightStrip && (
          <div className="mb-1.5 shrink-0 border-t border-[#EAEAEA] pt-2">
            <div className="flex items-start gap-4">
              <div className="w-16 shrink-0 pt-0.5 text-[12px] font-extrabold leading-tight text-[#E9501F]">
                핵심<br />인사이트
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-4">
                {slide.bullets.slice(0, 3).map((b, i) => renderBulletCard(b, i, true))}
              </div>
            </div>
          </div>
        )}

        {/* Footnote Bar */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#E5E5E5] pt-2 text-[12px] text-[#737373]">
          <span className="truncate">
            {slide.footnote ??
              `출처: ${bundle.project.brand_name} 팩트북 수집 자료 (${bundle.project.period_start} ~ ${bundle.project.period_end})`}
          </span>
          <span className="shrink-0 font-mono tabular-nums">
            PTKOREA · {bundle.project.brand_name}
          </span>
        </div>
      </div>
    </SlideStage>
  );
}
