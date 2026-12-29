"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { DataLabSeries } from "@/lib/types";

const SERIES_COLORS = [
  "#E9501F", // PTKOREA Orange (OWN)
  "#111111", // Deep Black (COMPETITOR 1)
  "#4A4A4A", // Neutral Charcoal (COMPETITOR 2)
  "#8C8C8C", // Muted Gray (COMPETITOR 3)
  "#4A4A4A", // Industry
];

/** 큰 수를 한국식 단위로 줄인다 (예: 3000000 → 300만, 150000000 → 1.5억). 축 숫자가 잘리지 않게 쓴다. */
export function formatKoreanNumber(value: unknown): string {
  const v = Number(value);
  if (!Number.isFinite(v)) return String(value ?? "");
  const abs = Math.abs(v);
  const trim = (n: number) => String(Number(n.toFixed(1)));
  if (abs >= 1e12) return `${trim(v / 1e12)}조`;
  if (abs >= 1e8) return `${trim(v / 1e8)}억`;
  if (abs >= 1e4) return `${trim(v / 1e4)}만`;
  return v.toLocaleString("ko-KR");
}

const UNIT_MULTIPLIERS: ReadonlyArray<[string, number]> = [
  ["십억", 1e9],
  ["천만", 1e7],
  ["백만", 1e6],
  ["십만", 1e5],
  ["조", 1e12],
  ["억", 1e8],
  ["만", 1e4],
  ["천", 1e3],
];

/** '십억 원' 같은 배수 단위가 붙은 시계열을 기본 단위('원') 기준 실수로 환산해 이중 단위('5.8만 십억 원')를 막는다. */
export function normalizeKoreanUnitSeries<T extends { value: number }>(
  items: T[],
  unit: string
): { items: T[]; baseUnit: string } {
  const u = (unit ?? "").trim();
  if (!u) return { items, baseUnit: "" };
  for (const [prefix, mult] of UNIT_MULTIPLIERS) {
    if (u.includes(prefix)) {
      const baseUnit = u.replace(prefix, "").trim();
      return {
        items: items.map((it) => ({ ...it, value: Number(it.value || 0) * mult })),
        baseUnit,
      };
    }
  }
  return { items, baseUnit: u };
}

const NUMERIC_AXIS_WIDTH = 58;

function textWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) w += /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u3000-\u9FFF]/.test(ch) ? fontSize : fontSize * 0.6;
  return w;
}

/** 범주 라벨을 축 폭 안에서 줄바꿈한다. 잘라내지 않고 최대 4줄까지 나눈다. */
export function wrapLabel(text: string, maxWidth: number, fontSize: number, maxLines = 4): string[] {
  const words = text.split(/(?<=\s)|(?<=·)/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = "";
  const push = () => {
    if (cur.trim()) lines.push(cur.trim());
    cur = "";
  };
  for (const word of words) {
    if (textWidth(cur + word, fontSize) <= maxWidth) {
      cur += word;
      continue;
    }
    push();
    let rest = word;
    while (textWidth(rest, fontSize) > maxWidth) {
      let cut = rest.length;
      while (cut > 1 && textWidth(rest.slice(0, cut), fontSize) > maxWidth) cut -= 1;
      lines.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut);
    }
    cur = rest;
  }
  push();
  if (lines.length > maxLines) {
    const head = lines.slice(0, maxLines - 1);
    head.push(lines.slice(maxLines - 1).join(" "));
    return head;
  }
  return lines.length ? lines : [""];
}

type TickProps = { x?: number | string; y?: number | string; payload?: { value?: unknown } };

/** 세로 막대 차트의 범주 라벨(왼쪽 축) — 축 폭에 맞춰 여러 줄로 그린다. */
function categoryTick(width: number, fontSize: number, fill = "#111111", fontWeight = 600) {
  const CategoryTick = ({ x = 0, y = 0, payload }: TickProps) => {
    const lines = wrapLabel(String(payload?.value ?? ""), width - 10, fontSize);
    const lh = fontSize * 1.18;
    const nx = Number(x);
    return (
      <text x={nx} y={Number(y)} textAnchor="end" fill={fill} fontSize={fontSize} fontWeight={fontWeight}>
        {lines.map((line, i) => (
          <tspan key={i} x={nx} dy={i === 0 ? -((lines.length - 1) * lh) / 2 + fontSize * 0.35 : lh}>
            {line}
          </tspan>
        ))}
      </text>
    );
  };
  return CategoryTick;
}

function pickSeriesColor(series: DataLabSeries, idx: number): string {
  if (series.owner_type === "OWN") return "#E9501F";
  if (series.owner_type === "INDUSTRY") return "#4A4A4A";
  return SERIES_COLORS[(idx % (SERIES_COLORS.length - 1)) + 1] ?? "#4A4A4A";
}

function filterSeriesByMetric(
  seriesList: DataLabSeries[],
  metricType: "SEARCH_TREND" | "SHOPPING_INSIGHT" | "ALL" = "SEARCH_TREND"
): DataLabSeries[] {
  if (metricType === "ALL") return seriesList;
  const filtered = seriesList.filter((s) => s.metric_type === metricType);
  return filtered.length > 0 ? filtered : seriesList;
}

export function DataLabTrendChart({
  seriesList,
  compact = false,
  fillHeight = false,
  metricType = "SEARCH_TREND",
  annotatePeaks = false,
}: {
  seriesList: DataLabSeries[];
  compact?: boolean;
  fillHeight?: boolean;
  metricType?: "SEARCH_TREND" | "SHOPPING_INSIGHT" | "ALL";
  /** 자사(없으면 첫 시리즈) 피크 시점을 차트 위에 표시 — 별도 피크 표를 대신한다. */
  annotatePeaks?: boolean;
}) {
  const activeSeries = filterSeriesByMetric(seriesList, metricType);
  if (activeSeries.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-ink-subtle">
        수집된 데이터랩 시계열 데이터가 없습니다.
      </div>
    );
  }

  const periods = Array.from(
    new Set(activeSeries.flatMap((s) => s.points.map((p) => p.period)))
  ).sort();

  const chartData = periods.map((period) => {
    const row: Record<string, string | number> = {
      period: period.slice(5),
      fullPeriod: period,
    };
    activeSeries.forEach((s) => {
      const pt = s.points.find((p) => p.period === period);
      if (pt) {
        row[s.id] = pt.ratio;
      }
    });
    return row;
  });

  const peakSeries = annotatePeaks
    ? activeSeries.find((s) => s.owner_type === "OWN") ?? activeSeries[0]
    : undefined;
  const peakPoint =
    peakSeries && peakSeries.points.length > 0
      ? peakSeries.points.reduce((best, p) => (p.ratio > best.ratio ? p : best), peakSeries.points[0])
      : undefined;

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : compact ? "h-[205px] w-full" : "h-64 w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
          <XAxis
            dataKey="period"
            tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E5E5E5",
              borderRadius: "8px",
              fontSize: "12px",
              boxShadow: "0 4px 12px rgba(17,17,17,0.08)",
            }}
            labelFormatter={(label) => `주차: ${String(label)}`}
            formatter={(value, name) => [`${Number(value ?? 0).toFixed(1)} (상대지수)`, String(name ?? "")]}
          />
          <Legend
            verticalAlign="top"
            align="left"
            wrapperStyle={{ fontSize: fillHeight ? "12px" : "11px", paddingBottom: "10px", top: 0 }}
            iconType="circle"
            iconSize={fillHeight ? 9 : 8}
          />
          {activeSeries.map((series, idx) => (
            <Line
              key={series.id}
              type="monotone"
              dataKey={series.id}
              name={
                metricType === "ALL"
                  ? `${series.group_label} (${series.metric_type === "SHOPPING_INSIGHT" ? "쇼핑" : "검색"})`
                  : series.group_label
              }
              stroke={pickSeriesColor(series, idx)}
              strokeWidth={series.owner_type === "OWN" ? (fillHeight ? 3 : 2.4) : fillHeight ? 2.2 : 1.75}
              dot={compact && !fillHeight ? false : { r: 2.5 }}
              activeDot={{ r: 5 }}
            />
          ))}
          {peakSeries && peakPoint && (
            <ReferenceDot
              x={peakPoint.period.slice(5)}
              y={peakPoint.ratio}
              r={5}
              fill={pickSeriesColor(peakSeries, 0)}
              stroke="#FFFFFF"
              label={{
                value: `피크 ${peakPoint.period.slice(5)} (${Math.round(peakPoint.ratio)})`,
                position: "top",
                fontSize: 12,
                fontWeight: 600,
                fill: "#111111",
              }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DataLabSosBarChart({
  seriesList,
  compact = false,
  fillHeight = false,
  metricType = "SEARCH_TREND",
}: {
  seriesList: DataLabSeries[];
  compact?: boolean;
  fillHeight?: boolean;
  metricType?: "SEARCH_TREND" | "SHOPPING_INSIGHT" | "ALL";
}) {
  if (metricType === "ALL") {
    const searchMap = new Map(
      seriesList
        .filter((s) => s.metric_type === "SEARCH_TREND")
        .map((s) => [s.group_label, s])
    );
    const shoppingMap = new Map(
      seriesList
        .filter((s) => s.metric_type === "SHOPPING_INSIGHT")
        .map((s) => [s.group_label, s])
    );
    const labels = Array.from(
      new Set([
        ...seriesList.filter((s) => s.metric_type === "SEARCH_TREND").map((s) => s.group_label),
        ...seriesList.filter((s) => s.metric_type === "SHOPPING_INSIGHT").map((s) => s.group_label),
      ])
    );
    if (labels.length === 0) {
      return (
        <div className="flex h-44 items-center justify-center text-xs text-ink-subtle">
          검색 점유율 데이터가 없습니다.
        </div>
      );
    }
    const groupedData = labels.map((label) => ({
      name: label,
      searchSos: searchMap.get(label)?.share_of_search_pct ?? 0,
      shoppingSos: shoppingMap.get(label)?.share_of_search_pct ?? 0,
    }));
    return (
      <div className={fillHeight ? "h-full min-h-[260px] w-full" : compact ? "h-[205px] w-full" : "h-64 w-full"}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={groupedData}
            layout="vertical"
            margin={{ top: 8, right: 26, left: 10, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
              unit="%"
              axisLine={{ stroke: "#E5E5E5" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={fillHeight ? 128 : 118}
              tick={categoryTick(fillHeight ? 128 : 118, fillHeight ? 12.5 : 11, "#111111", 600)}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#E5E5E5",
                borderRadius: "8px",
                fontSize: "12px",
              }}
              formatter={(value, name) => [
                `${Number(value ?? 0).toFixed(1)}%`,
                String(name ?? ""),
              ]}
            />
            <Legend
              verticalAlign="top"
              align="left"
              wrapperStyle={{ fontSize: fillHeight ? "12px" : "11px", paddingBottom: "10px", top: 0 }}
              iconType="square"
              iconSize={fillHeight ? 9 : 8}
            />
            <Bar
              dataKey="searchSos"
              name="통합검색 점유율 (%)"
              fill="#111111"
              radius={[0, 4, 4, 0]}
              barSize={fillHeight ? 16 : compact ? 9 : 11}
            />
            <Bar
              dataKey="shoppingSos"
              name="쇼핑 클릭 점유율 (%)"
              fill="#E9501F"
              radius={[0, 4, 4, 0]}
              barSize={fillHeight ? 16 : compact ? 9 : 11}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const activeSeries = filterSeriesByMetric(seriesList, metricType);
  if (activeSeries.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-ink-subtle">
        검색 점유율 데이터가 없습니다.
      </div>
    );
  }

  const barData = activeSeries.map((s, idx) => ({
    id: s.id,
    name: s.group_label,
    sos: s.share_of_search_pct,
    growth: s.growth_rate_pct,
    color: pickSeriesColor(s, idx),
  }));

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : compact ? "h-[205px] w-full" : "h-64 w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={barData}
          layout="vertical"
          margin={{ top: 8, right: 26, left: 10, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
            unit="%"
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={fillHeight ? 128 : 118}
            tick={categoryTick(fillHeight ? 128 : 118, fillHeight ? 12.5 : 11, "#111111", 600)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E5E5E5",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value) => [
              `${Number(value ?? 0).toFixed(1)}%`,
              metricType === "SHOPPING_INSIGHT" ? "쇼핑 클릭 점유율" : "검색 점유율(SoS)",
            ]}
          />
          <Bar dataKey="sos" radius={[0, 6, 6, 0]} barSize={fillHeight ? 28 : compact ? 18 : 22}>
            {barData.map((entry) => (
              <Cell key={entry.id} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VocSentimentChart({
  positive = 60,
  negative = 22,
  neutral = 18,
  brands,
  channels,
  compact = false,
  fillHeight = false,
}: {
  positive?: number;
  negative?: number;
  neutral?: number;
  brands?: Array<{
    brand: string;
    positive: number;
    neutral: number;
    negative: number;
    is_own?: boolean;
    sample_size?: number;
    low_sample?: boolean;
  }>;
  /** 채널별 소비자 발화 수 — 감성 막대 아래 가로 막대로 함께 표시 (4-2). */
  channels?: Array<{ label: string; value: number; share_pct?: number }>;
  compact?: boolean;
  fillHeight?: boolean;
}) {
  const sourceRows =
    brands && brands.length > 0
      ? brands.filter((b) => b.positive + b.neutral + b.negative > 0)
      : [{ brand: "전체", positive, neutral, negative, is_own: true }];

  const rows = (sourceRows.length > 0 ? sourceRows : [{ brand: "전체", positive: 1, neutral: 0, negative: 0 }]).map((b) => {
    const tot = Math.max(1, b.positive + b.neutral + b.negative);
    const posPct = Math.round((b.positive / tot) * 1000) / 10;
    const negPct = Math.round((b.negative / tot) * 1000) / 10;
    const neuPct = Math.max(0, Math.round((100 - posPct - negPct) * 10) / 10);
    return {
      brand: b.brand,
      posPct,
      neuPct,
      negPct,
    };
  });
  const channelRows = (channels ?? []).filter((c) => Number(c.value) > 0).slice(0, 6);
  const channelMax = Math.max(1, ...channelRows.map((c) => Number(c.value)));

  const renderPctLabel = (val: unknown) => {
    const n = Number(val ?? 0);
    return n >= 10 ? `${n.toFixed(0)}%` : "";
  };

  const hasN = Boolean(brands && brands.length > 0);
  const sentimentChart = (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 6, right: 20, left: 6, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            unit="%"
            tick={{ fontSize: fillHeight ? 11.5 : 10, fill: "#4A4A4A" }}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="brand"
            width={hasN ? (fillHeight ? 170 : 150) : fillHeight ? 96 : 82}
            tick={categoryTick(hasN ? (fillHeight ? 170 : 150) : fillHeight ? 96 : 82, fillHeight ? 12.5 : 11, "#111111", 700)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E5E5E5",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value, name) => [`${Number(value ?? 0).toFixed(1)}%`, String(name ?? "")]}
          />
          <Legend
            verticalAlign="top"
            align="left"
            wrapperStyle={{ fontSize: fillHeight ? "12px" : "11px", paddingBottom: "10px", top: 0 }}
            iconType="square"
            iconSize={9}
          />
          <Bar dataKey="posPct" name="긍정" stackId="sent" fill="#111111" barSize={rows.length > 1 ? 26 : 34}>
            <LabelList dataKey="posPct" position="center" formatter={renderPctLabel} style={{ fill: "#FFFFFF", fontSize: "11px", fontWeight: 600 }} />
          </Bar>
          <Bar dataKey="neuPct" name="중립" stackId="sent" fill="#8C8C8C" barSize={rows.length > 1 ? 26 : 34}>
            <LabelList dataKey="neuPct" position="center" formatter={renderPctLabel} style={{ fill: "#FFFFFF", fontSize: "11px", fontWeight: 600 }} />
          </Bar>
          <Bar dataKey="negPct" name="부정, 우려" stackId="sent" fill="#DC2626" barSize={rows.length > 1 ? 26 : 34} radius={[0, 4, 4, 0]}>
            <LabelList dataKey="negPct" position="center" formatter={renderPctLabel} style={{ fill: "#FFFFFF", fontSize: "11px", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
  );

  if (channelRows.length === 0) {
    return (
      <div className={fillHeight ? "h-full min-h-[220px] w-full" : compact ? "h-40 w-full" : "h-52 w-full"}>
        {sentimentChart}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${fillHeight ? "h-full min-h-[260px] w-full" : "h-72 w-full"}`}>
      <div className="min-h-[120px] flex-[1.1]">{sentimentChart}</div>
      <div className="flex-1">
        <p className="mb-1.5 text-[13px] font-semibold text-ink">채널별 소비자 발화 수</p>
        <ul className="flex flex-col gap-1.5">
          {channelRows.map((c) => (
            <li key={c.label} className="flex items-center gap-2 text-[12px]">
              <span className="w-[110px] shrink-0 truncate font-semibold text-ink">{c.label}</span>
              <span className="relative h-4 flex-1 rounded-[8px] bg-surface">
                <span
                  className="absolute inset-y-0 left-0 rounded-[8px] bg-ink"
                  style={{ width: `${(Number(c.value) / channelMax) * 100}%` }}
                />
              </span>
              <span className="w-[88px] shrink-0 text-right font-semibold tabular-nums text-ink">
                {c.value}건{c.share_pct !== undefined ? ` (${Math.round(c.share_pct)}%)` : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function HorizontalDataBarChart({
  items,
  unit = "",
  fillHeight = false,
}: {
  items: Array<{ label: string; value: number; highlight?: boolean }>;
  unit?: string;
  fillHeight?: boolean;
}) {
  if (!items || items.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-xs text-ink-subtle">
        수집된 비교 수치 데이터가 없습니다.
      </div>
    );
  }

  const { items: normItems, baseUnit } = normalizeKoreanUnitSeries(items, unit);

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : "h-[205px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={normItems}
          layout="vertical"
          margin={{ top: 8, right: 28, left: 10, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={formatKoreanNumber}
            tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
            unit={baseUnit && baseUnit.length <= 4 ? baseUnit : ""}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={fillHeight ? 124 : 110}
            tick={categoryTick(fillHeight ? 124 : 110, fillHeight ? 12.5 : 11, "#111111", 600)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E5E5E5",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value) => [
              `${formatKoreanNumber(value)}${baseUnit ? ` ${baseUnit}` : ""}`,
              "수치",
            ]}
          />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={fillHeight ? 28 : 18}>
            {normItems.map((entry, idx) => (
              <Cell
                key={`${entry.label}-${idx}`}
                fill={entry.highlight ? "#E9501F" : "#111111"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PriceDiscountChart({
  items,
  unit = "만원",
  fillHeight = false,
}: {
  items: Array<{
    label: string;
    list_price: number;
    sale_price: number;
    discount_pct?: number;
  }>;
  unit?: string;
  fillHeight?: boolean;
}) {
  if (!items || items.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-[12px] text-ink-subtle">
        수집된 정가, 할인가 비교 데이터가 없습니다.
      </div>
    );
  }

  // 덤벨 차트: 정가(회색)와 할인가(오렌지)를 선으로 이어 '할인 폭'이 선 길이로 읽히게 한다.
  const values = items.flatMap((it) => [Number(it.list_price) || 0, Number(it.sale_price) || 0]).filter((v) => v > 0);
  const maxV = values.length > 0 ? Math.max(...values) : 1;
  const minV = values.length > 0 ? Math.min(...values) : 0;
  const lo = Math.max(0, minV * 0.72);
  const hi = maxV * 1.08;
  const pos = (v: number) => `${((v - lo) / Math.max(0.0001, hi - lo)) * 100}%`;
  const fmtPrice = (v: number) => (unit === "원" ? v.toLocaleString("ko-KR") : String(v));

  return (
    <div className={`flex flex-col ${fillHeight ? "h-full min-h-[220px]" : "h-[205px]"} w-full`}>
      <div className="mb-2 flex items-center gap-4 text-[12px] text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-ink-subtle" />공식 정가
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emphasis" />실판매/할인가
        </span>
        <span className="ml-auto text-[11px] text-ink-subtle">단위: {unit}</span>
      </div>
      <ul className="flex flex-1 flex-col justify-around">
        {items.map((it) => {
          const list = Number(it.list_price) || 0;
          const sale = Number(it.sale_price) || list;
          const disc =
            it.discount_pct ?? (list > 0 && sale < list ? Math.round((1 - sale / list) * 100) : undefined);
          const left = Math.min(list, sale);
          const right = Math.max(list, sale);
          const samePrice = Math.abs(list - sale) <= maxV * 0.005;
          return (
            <li key={it.label} className="flex items-center gap-3">
              <span className="w-[120px] shrink-0 truncate text-[13px] font-semibold text-ink">{it.label}</span>
              <span className="relative h-5 flex-1">
                <span
                  className="absolute top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-line"
                  style={{ left: pos(left), width: `calc(${pos(right)} - ${pos(left)})` }}
                />
                <span
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-subtle ${
                    samePrice ? "h-4 w-4 opacity-85" : "h-3.5 w-3.5"
                  }`}
                  style={{ left: pos(list) }}
                  title={`공식 정가 ${fmtPrice(list)}${unit}`}
                />
                <span
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emphasis ${
                    samePrice ? "h-2.5 w-2.5" : "h-3.5 w-3.5"
                  }`}
                  style={{ left: pos(sale) }}
                  title={`실판매가 ${fmtPrice(sale)}${unit}`}
                />
              </span>
              <span className="w-[116px] shrink-0 text-right text-[13px] font-semibold tabular-nums text-ink">
                {fmtPrice(sale)}
                {unit}
                {disc ? <span className="ml-1 text-emphasis">-{Math.round(disc)}%</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PressMonthlyChart({
  items,
  fillHeight = false,
}: {
  items: Array<{ label: string; value: number; highlight?: boolean }>;
  fillHeight?: boolean;
}) {
  if (!items || items.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-[12px] text-ink-subtle">
        집계된 월별 언론 보도 데이터가 없습니다.
      </div>
    );
  }
  const peakVal = Math.max(...items.map((i) => Number(i.value || 0)), 0);

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : "h-[205px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: fillHeight ? 12.5 : 12, fill: "#4A4A4A" }}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            width={NUMERIC_AXIS_WIDTH}
            tickFormatter={formatKoreanNumber}
            tick={{ fontSize: fillHeight ? 12.5 : 12, fill: "#4A4A4A" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E5E5E5",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value) => [`${Number(value ?? 0)}건`, "언론 보도량"]}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={fillHeight ? 32 : 26}>
            {items.map((entry, idx) => (
              <Cell
                key={`${entry.label}-${idx}`}
                fill={entry.value === peakVal && peakVal > 0 ? "#E9501F" : "#111111"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PressBrandCompareChart({
  items,
  fillHeight = false,
}: {
  items: Array<{ label: string; value: number; highlight?: boolean }>;
  fillHeight?: boolean;
}) {
  return <HorizontalDataBarChart items={items} unit="건" fillHeight={fillHeight} />;
}

const TOPIC_COLORS = ["#111111", "#E9501F", "#4A4A4A", "#8C8C8C", "#E5E5E5"];

/** 3-5: 브랜드별 보도량을 주제별로 쌓은 가로 막대 */
export function PressBrandTopicStackedChart({
  rows,
  topics,
  fillHeight = false,
}: {
  rows: Array<{ brand: string; counts: number[]; is_own?: boolean }>;
  topics: string[];
  fillHeight?: boolean;
}) {
  const topicList = topics.slice(0, 5);
  const data = rows
    .map((r) => {
      const row: Record<string, string | number> = { brand: r.brand };
      let total = 0;
      topicList.forEach((t, i) => {
        const v = Number(r.counts?.[i] ?? 0);
        row[`t${i}`] = v;
        total += v;
      });
      row.total = total;
      return row;
    })
    .filter((r) => Number(r.total) > 0);
  if (data.length === 0 || topicList.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-[12px] text-ink-subtle">
        브랜드별 보도 주제 데이터가 없습니다.
      </div>
    );
  }
  return (
    <div className={fillHeight ? "h-full min-h-[240px] w-full" : "h-[220px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 6, right: 40, left: 6, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#4A4A4A" }} axisLine={{ stroke: "#E5E5E5" }} tickLine={false} />
          <YAxis
            type="category"
            dataKey="brand"
            width={104}
            tick={categoryTick(104, 12.5, "#111111", 700)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#E5E5E5", borderRadius: "8px", fontSize: "12px" }}
            formatter={(value, name) => [`${Number(value ?? 0)}건`, String(name ?? "")]}
          />
          <Legend verticalAlign="top" align="left" wrapperStyle={{ fontSize: "12px", paddingBottom: "8px", top: 0 }} iconType="square" iconSize={9} />
          {topicList.map((t, i) => (
            <Bar key={t} dataKey={`t${i}`} name={t} stackId="press" fill={TOPIC_COLORS[i % TOPIC_COLORS.length]} barSize={24}>
              {i === topicList.length - 1 && (
                <LabelList dataKey="total" position="right" formatter={(v: unknown) => `${Number(v ?? 0)}건`} style={{ fill: "#111111", fontSize: "12px", fontWeight: 600 }} />
              )}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** 2-1: 같은 단위의 연도별 시장 규모 시계열 (최근 연도 강조) */
export function MarketSizeSeriesChart({
  items,
  unit = "",
  fillHeight = false,
}: {
  items: Array<{ label: string; value: number; highlight?: boolean }>;
  unit?: string;
  fillHeight?: boolean;
}) {
  if (!items || items.length < 2) return null;
  const { items: normItems, baseUnit } = normalizeKoreanUnitSeries(items, unit);
  const unitSuffix = baseUnit && baseUnit.length <= 2 ? baseUnit : "";
  return (
    <div className={fillHeight ? "h-full min-h-[220px] w-full" : "h-[205px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={normItems} margin={{ top: 18, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12.5, fill: "#4A4A4A" }} axisLine={{ stroke: "#E5E5E5" }} tickLine={false} />
          <YAxis width={NUMERIC_AXIS_WIDTH} tickFormatter={formatKoreanNumber} tick={{ fontSize: 12, fill: "#4A4A4A" }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ backgroundColor: "#FFFFFF", borderColor: "#E5E5E5", borderRadius: "8px", fontSize: "12px" }}
            formatter={(value) => [`${formatKoreanNumber(value)}${baseUnit ? ` ${baseUnit}` : ""}`, "시장 규모"]}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={36}>
            {normItems.map((entry, idx) => (
              <Cell key={`${entry.label}-${idx}`} fill={entry.highlight || idx === normItems.length - 1 ? "#E9501F" : "#111111"} />
            ))}
            <LabelList
              dataKey="value"
              position="top"
              formatter={(v: unknown) => `${formatKoreanNumber(v)}${unitSuffix}`}
              style={{ fill: "#111111", fontSize: "12px", fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface HeatmapCell {
  brand: string;
  score: number;
  note?: string;
  /** 크리에이티브 5기준 히트맵: 묶음별 평균(소수 1자리) — score 는 반올림 값 */
  avg?: number;
  evidence_count?: number;
  evidence?: Array<{ title?: string; quote?: string; channel?: string; source_url?: string | null }>;
}

export function MarketingHeatmapChart({
  brands,
  rows,
  fillHeight = false,
  wrapCell,
}: {
  brands: string[];
  rows: Array<{
    axis: string;
    scores: HeatmapCell[];
  }>;
  fillHeight?: boolean;
  /** 칸에 근거 팝오버 등을 씌울 때 사용 (웹 장표 전용). */
  wrapCell?: (axis: string, cell: HeatmapCell | undefined, node: React.ReactNode) => React.ReactNode;
}) {
  if (!rows || rows.length === 0 || !brands || brands.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-[12px] text-ink-subtle">
        마케팅 활동 강도 히트맵 데이터가 없습니다.
      </div>
    );
  }

  const scoreStyle = (score: number): { bg: string; text: string; label: string } => {
    if (score >= 5) return { bg: "#E9501F", text: "#FFFFFF", label: "5 (최상)" };
    if (score === 4) return { bg: "#E9501F", text: "#111111", label: "4 (높음)" };
    if (score === 3) return { bg: "#111111", text: "#FFFFFF", label: "3 (보통)" };
    if (score === 2) return { bg: "#E5E5E5", text: "#111111", label: "2 (제한)" };
    return { bg: "#FAFAFA", text: "#8C8C8C", label: "1 (미미)" };
  };

  return (
    <div className={fillHeight ? "h-full" : "overflow-x-auto"}>
      <table className={`w-full border-collapse ${fillHeight ? "h-full text-[13px]" : "text-[12px]"}`}>
        <thead>
          <tr className="border-b border-line">
            <th className="py-1.5 pr-2.5 text-left font-semibold text-ink">마케팅 6분류</th>
            {brands.map((b) => (
              <th key={b} className="px-1.5 py-1.5 text-center font-semibold text-ink">
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.axis}>
              <td className={`${fillHeight ? "py-2" : "py-1"} pr-2.5 font-semibold text-ink whitespace-nowrap`}>
                {row.axis}
              </td>
              {brands.map((b, idx) => {
                const matched = row.scores.find((s) => s.brand === b) ?? row.scores[idx];
                const sc = Number(matched?.score ?? 1);
                const st = scoreStyle(sc);
                const box = (
                  <div
                    className={`mx-auto flex min-w-[66px] items-center justify-center rounded-[8px] border border-line px-2 font-semibold tabular-nums ${
                      fillHeight ? "h-9 text-[13px]" : "h-6 text-[12px]"
                    }`}
                    style={{ backgroundColor: st.bg, color: st.text }}
                  >
                    {st.label}
                  </div>
                );
                return (
                  <td key={`${row.axis}-${b}`} className="p-1 text-center">
                    {wrapCell ? wrapCell(row.axis, matched, box) : box}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PositioningMap2x2Chart({
  series,
  fillHeight = false,
}: {
  series: DataLabSeries[];
  fillHeight?: boolean;
}) {
  const searchSeries = filterSeriesByMetric(series, "SEARCH_TREND").filter(
    (s) => s.owner_type !== "INDUSTRY"
  );
  const points = searchSeries.map((s, idx) => ({
    label: s.group_label,
    sos: Number((s.share_of_search_pct ?? 0).toFixed(1)),
    growth: Number((s.growth_rate_pct ?? 0).toFixed(1)),
    size: s.owner_type === "OWN" ? 320 : 210,
    color:
      s.owner_type === "OWN"
        ? "#E9501F"
        : ["#111111", "#4A4A4A", "#4A4A4A"][idx % 3] ?? "#4A4A4A",
    isOwn: s.owner_type === "OWN",
  }));

  if (points.length < 2) {
    return (
      <div
        className={`${
          fillHeight ? "h-full min-h-[220px]" : "h-[240px]"
        } flex items-center justify-center text-xs text-ink-muted`}
      >
        2x2 위치 비교도를 그리기 위한 비교 브랜드 검색 데이터가 부족합니다.
      </div>
    );
  }

  const meanSos = Number(
    (points.reduce((acc, p) => acc + p.sos, 0) / points.length).toFixed(1)
  );
  const maxSos = Math.max(...points.map((p) => p.sos), 15);
  const minGrowth = Math.min(...points.map((p) => p.growth), -10);
  const maxGrowth = Math.max(...points.map((p) => p.growth), 15);

  return (
    <div className={`relative w-full ${fillHeight ? "h-full min-h-[240px]" : "h-[260px]"}`}>
      <div className="pointer-events-none absolute right-3 top-2 z-10 text-[11px] font-semibold text-ink">
        고점유, 고성장 (Lead)
      </div>
      <div className="pointer-events-none absolute left-14 top-2 z-10 text-[11px] font-semibold text-emphasis">
        저점유, 고성장 (Rising)
      </div>
      <div className="pointer-events-none absolute bottom-9 right-3 z-10 text-[11px] text-ink-muted">
        고점유, 정체 (Defend)
      </div>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 26, right: 24, left: 4, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
          <XAxis
            type="number"
            dataKey="sos"
            name="검색 점유율"
            unit="%"
            domain={[0, Math.ceil(maxSos * 1.2)]}
            tick={{ fontSize: 11, fill: "#4A4A4A" }}
            tickLine={false}
            axisLine={{ stroke: "#E5E5E5" }}
          />
          <YAxis
            type="number"
            dataKey="growth"
            name="기간 성장률"
            unit="%"
            domain={[Math.floor(minGrowth - 6), Math.ceil(maxGrowth + 8)]}
            tick={{ fontSize: 11, fill: "#4A4A4A" }}
            tickLine={false}
            axisLine={{ stroke: "#E5E5E5" }}
          />
          <ZAxis type="number" dataKey="size" range={[140, 320]} />
          <ReferenceLine
            x={meanSos}
            stroke="#8C8C8C"
            strokeDasharray="4 4"
            label={{
              value: `평균 ${meanSos}%`,
              position: "insideTopRight",
              fill: "#4A4A4A",
              fontSize: 10,
            }}
          />
          <ReferenceLine y={0} stroke="#8C8C8C" strokeDasharray="4 4" />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E5E5E5",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(val, name) => [`${Number(val ?? 0).toFixed(1)}%`, String(name ?? "")]}
            labelFormatter={(_, payload) =>
              String(payload?.[0]?.payload?.label ?? "")
            }
          />
          <Scatter data={points} name="브랜드 위치">
            {points.map((entry, idx) => (
              <Cell
                key={`pos-${idx}`}
                fill={entry.color}
                fillOpacity={entry.isOwn ? 0.95 : 0.8}
              />
            ))}
            <LabelList
              dataKey="label"
              content={(props: { x?: string | number; y?: string | number; value?: string | number; index?: number }) => {
                const idx = typeof props.index === "number" ? props.index : 0;
                const pt = points[idx];
                const px = Number(props.x ?? 0);
                const py = Number(props.y ?? 0);
                if (!pt || !Number.isFinite(px) || !Number.isFinite(py)) return null;
                // 인접 점과의 상대 위치에 따라 위/아래/좌/우로 라벨 오프셋 분산
                const sosSpan = Math.max(1, maxSos);
                const grSpan = Math.max(1, maxGrowth - minGrowth + 14);
                let dy = -12;
                let dx = 0;
                let anchor: "middle" | "start" | "end" = "middle";
                for (let j = 0; j < points.length; j += 1) {
                  if (j === idx) continue;
                  const other = points[j];
                  const dist = Math.hypot((pt.sos - other.sos) / sosSpan, (pt.growth - other.growth) / grSpan);
                  if (dist < 0.16) {
                    if (pt.growth < other.growth || (pt.growth === other.growth && idx > j)) {
                      dy = 18;
                    } else {
                      dy = -14;
                    }
                    if (Math.abs(pt.sos - other.sos) / sosSpan < 0.08) {
                      dx = pt.sos >= other.sos ? 10 : -10;
                      anchor = pt.sos >= other.sos ? "start" : "end";
                    }
                  }
                }
                return (
                  <text
                    x={px + dx}
                    y={py + dy}
                    textAnchor={anchor}
                    fill={pt.isOwn ? "#E9501F" : "#111111"}
                    fontSize={11.5}
                    fontWeight={pt.isOwn ? 700 : 600}
                  >
                    {String(props.value ?? pt.label)}
                  </text>
                );
              }}
            />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DecouplingDualChart({
  decoupling,
  fillHeight = false,
}: {
  decoupling: {
    macro_label: string;
    macro_growth_pct: number;
    own_label: string;
    own_growth_pct: number;
    gap_pct: number;
    macro_points: Array<{ period: string; ratio: number }>;
    own_points: Array<{ period: string; ratio: number }>;
    headline_hint?: string;
  };
  fillHeight?: boolean;
}) {
  const macroPos = decoupling.macro_growth_pct >= 0;
  const ownNeg = decoupling.own_growth_pct < 0;
  const macroColor = macroPos ? "#111111" : "#4A4A4A";
  const ownColor = ownNeg ? "#DC2626" : "#E9501F";

  const panels = [
    {
      title: decoupling.macro_label,
      growth: decoupling.macro_growth_pct,
      points: decoupling.macro_points,
      color: macroColor,
      badgeBg: macroPos ? "text-ink" : "text-ink-muted",
    },
    {
      title: decoupling.own_label,
      growth: decoupling.own_growth_pct,
      points: decoupling.own_points,
      color: ownColor,
      badgeBg: ownNeg ? "text-negative" : "text-emphasis",
    },
  ];

  return (
    <div className={`flex flex-col justify-between gap-2 ${fillHeight ? "h-full min-h-[240px]" : "h-[260px]"}`}>
      <div className="flex shrink-0 items-center justify-between border-b border-line pb-1.5">
        <span className="text-[12px] font-semibold text-ink">
          거시 수요 vs 자사 검색 디커플링 교차 비교
        </span>
        <span
          className={`text-[11px] font-semibold tabular-nums ${
            decoupling.gap_pct < 0 ? "text-negative" : "text-ink"
          }`}
        >
          격차 {decoupling.gap_pct >= 0 ? "+" : ""}
          {decoupling.gap_pct.toFixed(1)}%p
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        {panels.map((p, idx) => (
          <div
            key={idx}
            className="flex min-h-0 flex-col"
          >
            <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
              <span className="truncate text-[12px] font-semibold text-ink">
                {p.title}
              </span>
              <span className={`shrink-0 text-[11px] font-semibold tabular-nums ${p.badgeBg}`}>
                {p.growth >= 0 ? "+" : ""}
                {p.growth.toFixed(1)}%
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={p.points} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                  <XAxis
                    dataKey="period"
                    tickFormatter={(v) => String(v).slice(5)}
                    tick={{ fontSize: 10, fill: "#4A4A4A" }}
                    axisLine={{ stroke: "#E5E5E5" }}
                    tickLine={false}
                    minTickGap={18}
                  />
                  <YAxis
                    domain={[0, "auto"]}
                    width={50}
                    tickFormatter={formatKoreanNumber}
                    tick={{ fontSize: 10, fill: "#4A4A4A" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E5E5E5",
                      borderRadius: "6px",
                      fontSize: "11.5px",
                    }}
                    formatter={(val) => [`${Number(val ?? 0).toFixed(1)}`, "상대지수"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="ratio"
                    stroke={p.color}
                    strokeWidth={2.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
