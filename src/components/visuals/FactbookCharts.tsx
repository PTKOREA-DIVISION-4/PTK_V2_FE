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
  "#666666", // Neutral Charcoal (COMPETITOR 2)
  "#999999", // Muted Gray (COMPETITOR 3)
  "#3A3A3A", // Industry
];

function pickSeriesColor(series: DataLabSeries, idx: number): string {
  if (series.owner_type === "OWN") return "#E9501F";
  if (series.owner_type === "INDUSTRY") return "#3A3A3A";
  return SERIES_COLORS[(idx % (SERIES_COLORS.length - 1)) + 1] ?? "#666666";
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
}: {
  seriesList: DataLabSeries[];
  compact?: boolean;
  fillHeight?: boolean;
  metricType?: "SEARCH_TREND" | "SHOPPING_INSIGHT" | "ALL";
}) {
  const activeSeries = filterSeriesByMetric(seriesList, metricType);
  if (activeSeries.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-xs text-[#8C8C8C]">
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

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : compact ? "h-[205px] w-full" : "h-64 w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 16, left: -10, bottom: 4 }}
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
              borderColor: "#D4D4D4",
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
        <div className="flex h-44 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-xs text-[#8C8C8C]">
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
              tick={{ fontSize: fillHeight ? 12.5 : 11, fill: "#111111", fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#D4D4D4",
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
              name="통합검색 SoS (%)"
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
      <div className="flex h-44 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-xs text-[#8C8C8C]">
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
            tick={{ fontSize: fillHeight ? 12.5 : 11, fill: "#111111", fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#D4D4D4",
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
  compact = false,
  fillHeight = false,
}: {
  positive?: number;
  negative?: number;
  neutral?: number;
  compact?: boolean;
  fillHeight?: boolean;
}) {
  const total = Math.max(1, positive + negative + neutral);
  const posPct = Math.round((positive / total) * 1000) / 10;
  const negPct = Math.round((negative / total) * 1000) / 10;
  const neuPct = Math.round((neutral / total) * 1000) / 10;
  const data = [
    { label: "긍정", pct: posPct, count: positive, color: "#1F8A5B" },
    { label: "부정 · 아쉬움", pct: negPct, count: negative, color: "#DC2626" },
    { label: "중립 · 비교", pct: neuPct, count: neutral, color: "#8C8C8C" },
  ];

  return (
    <div className={fillHeight ? "h-full min-h-[240px] w-full" : compact ? "h-40 w-full" : "h-52 w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 26, left: 6, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            unit="%"
            tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={fillHeight ? 102 : 88}
            tick={{ fontSize: fillHeight ? 13 : 11, fill: "#111111", fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#D4D4D4",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value) => [`${Number(value ?? 0)}%`, "비중"]}
          />
          <Bar dataKey="pct" radius={[0, 6, 6, 0]} barSize={fillHeight ? 30 : 20}>
            {data.map((entry) => (
              <Cell key={entry.label} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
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
      <div className="flex h-40 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-xs text-[#8C8C8C]">
        수집된 비교 수치 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : "h-[205px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={items}
          layout="vertical"
          margin={{ top: 8, right: 28, left: 10, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis
            type="number"
            tick={{ fontSize: fillHeight ? 12 : 10, fill: "#4A4A4A" }}
            unit={unit && unit.length <= 4 ? unit : ""}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={fillHeight ? 124 : 110}
            tick={{ fontSize: fillHeight ? 12.5 : 11, fill: "#111111", fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#D4D4D4",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value) => [
              `${Number(value ?? 0).toLocaleString()}${unit ? ` ${unit}` : ""}`,
              "수치",
            ]}
          />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={fillHeight ? 28 : 18}>
            {items.map((entry, idx) => (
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
      <div className="flex h-44 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-[12px] text-[#8C8C8C]">
        수집된 정가·할인가 비교 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : "h-[205px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={items}
          layout="vertical"
          margin={{ top: 6, right: 24, left: 10, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
          <XAxis
            type="number"
            tick={{ fontSize: fillHeight ? 12.5 : 12, fill: "#4A4A4A" }}
            unit={unit}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={fillHeight ? 128 : 112}
            tick={{ fontSize: fillHeight ? 13 : 12, fill: "#111111", fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#D4D4D4",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(val, name) => [
              `${Number(val ?? 0).toLocaleString()} ${unit}`,
              name === "list_price" ? "공식 정가" : "실판매/할인가",
            ]}
          />
          <Legend
            verticalAlign="top"
            align="left"
            wrapperStyle={{ fontSize: fillHeight ? "12px" : "11px", paddingBottom: "10px", top: 0 }}
            formatter={(val) => (val === "list_price" ? "공식 정가" : "실판매/할인가")}
          />
          <Bar dataKey="list_price" fill="#D4D4D4" radius={[0, 4, 4, 0]} barSize={fillHeight ? 16 : 10} />
          <Bar dataKey="sale_price" fill="#E9501F" radius={[0, 4, 4, 0]} barSize={fillHeight ? 16 : 10} />
        </BarChart>
      </ResponsiveContainer>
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
      <div className="flex h-44 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-[12px] text-[#8C8C8C]">
        집계된 월별 언론 보도 데이터가 없습니다.
      </div>
    );
  }
  const peakVal = Math.max(...items.map((i) => Number(i.value || 0)), 0);

  return (
    <div className={fillHeight ? "h-full min-h-[260px] w-full" : "h-[205px] w-full"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ top: 8, right: 16, left: -10, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: fillHeight ? 12.5 : 12, fill: "#4A4A4A" }}
            axisLine={{ stroke: "#E5E5E5" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: fillHeight ? 12.5 : 12, fill: "#4A4A4A" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#D4D4D4",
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

export function MarketingHeatmapChart({
  brands,
  rows,
  fillHeight = false,
}: {
  brands: string[];
  rows: Array<{
    axis: string;
    scores: Array<{ brand: string; score: number }>;
  }>;
  fillHeight?: boolean;
}) {
  if (!rows || rows.length === 0 || !brands || brands.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-[8px] border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-[12px] text-[#8C8C8C]">
        마케팅 활동 강도 히트맵 데이터가 없습니다.
      </div>
    );
  }

  const scoreStyle = (score: number): { bg: string; text: string; label: string } => {
    if (score >= 5) return { bg: "#E9501F", text: "#FFFFFF", label: "5 · 최상" };
    if (score === 4) return { bg: "#F48A66", text: "#111111", label: "4 · 높음" };
    if (score === 3) return { bg: "#111111", text: "#FFFFFF", label: "3 · 보통" };
    if (score === 2) return { bg: "#E5E5E5", text: "#111111", label: "2 · 제한" };
    return { bg: "#FAFAFA", text: "#8C8C8C", label: "1 · 미미" };
  };

  return (
    <div className={fillHeight ? "h-full overflow-x-auto" : "overflow-x-auto"}>
      <table className={`w-full border-collapse ${fillHeight ? "h-full text-[13.5px]" : "text-[12px]"}`}>
        <thead>
          <tr className="border-b border-[#E5E5E5]">
            <th className="py-1.5 pr-2.5 text-left font-bold text-[#111111]">마케팅 6분류</th>
            {brands.map((b) => (
              <th key={b} className="px-1.5 py-1.5 text-center font-bold text-[#111111]">
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5E5E5]">
          {rows.map((row) => (
            <tr key={row.axis}>
              <td className={`${fillHeight ? "py-2" : "py-1"} pr-2.5 font-semibold text-[#111111] whitespace-nowrap`}>
                {row.axis}
              </td>
              {brands.map((b, idx) => {
                const matched = row.scores.find((s) => s.brand === b) ?? row.scores[idx];
                const sc = Number(matched?.score ?? 1);
                const st = scoreStyle(sc);
                return (
                  <td key={`${row.axis}-${b}`} className="p-1 text-center">
                    <div
                      className={`mx-auto flex min-w-[66px] items-center justify-center rounded-[5px] border border-[#E5E5E5] px-2 font-bold tabular-nums ${
                        fillHeight ? "h-9 text-[13px]" : "h-6 text-[12px]"
                      }`}
                      style={{ backgroundColor: st.bg, color: st.text }}
                    >
                      {st.label}
                    </div>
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
        : ["#111111", "#475569", "#64748B"][idx % 3] ?? "#475569",
    isOwn: s.owner_type === "OWN",
  }));

  if (points.length < 2) {
    return (
      <div
        className={`${
          fillHeight ? "h-full min-h-[220px]" : "h-[240px]"
        } flex items-center justify-center rounded-lg border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-xs text-[#737373]`}
      >
        2x2 포지셔닝 맵 렌더링을 위한 비교 브랜드 검색 데이터가 부족합니다.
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
      <div className="pointer-events-none absolute right-3 top-2 z-10 text-[11px] font-semibold text-[#1F8A5B]">
        고점유 · 고성장 (Lead)
      </div>
      <div className="pointer-events-none absolute left-14 top-2 z-10 text-[11px] font-semibold text-[#E9501F]">
        저점유 · 고성장 (Rising)
      </div>
      <div className="pointer-events-none absolute bottom-9 right-3 z-10 text-[11px] font-medium text-[#737373]">
        고점유 · 정체 (Defend)
      </div>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 26, right: 24, left: 4, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
          <XAxis
            type="number"
            dataKey="sos"
            name="검색 점유율(SoS)"
            unit="%"
            domain={[0, Math.ceil(maxSos * 1.2)]}
            tick={{ fontSize: 11, fill: "#4A4A4A" }}
            tickLine={false}
            axisLine={{ stroke: "#D4D4D4" }}
          />
          <YAxis
            type="number"
            dataKey="growth"
            name="기간 성장률"
            unit="%"
            domain={[Math.floor(minGrowth - 6), Math.ceil(maxGrowth + 8)]}
            tick={{ fontSize: 11, fill: "#4A4A4A" }}
            tickLine={false}
            axisLine={{ stroke: "#D4D4D4" }}
          />
          <ZAxis type="number" dataKey="size" range={[140, 320]} />
          <ReferenceLine
            x={meanSos}
            stroke="#A3A3A3"
            strokeDasharray="4 4"
            label={{
              value: `평균 ${meanSos}%`,
              position: "insideTopRight",
              fill: "#737373",
              fontSize: 10,
            }}
          />
          <ReferenceLine y={0} stroke="#A3A3A3" strokeDasharray="4 4" />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#D4D4D4",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(val, name) => [`${Number(val ?? 0).toFixed(1)}%`, String(name ?? "")]}
            labelFormatter={(_, payload) =>
              String(payload?.[0]?.payload?.label ?? "")
            }
          />
          <Scatter data={points} name="브랜드 포지션">
            {points.map((entry, idx) => (
              <Cell
                key={`pos-${idx}`}
                fill={entry.color}
                fillOpacity={entry.isOwn ? 0.95 : 0.8}
              />
            ))}
            <LabelList
              dataKey="label"
              position="top"
              style={{ fontSize: "11.5px", fontWeight: 700, fill: "#111111" }}
            />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
