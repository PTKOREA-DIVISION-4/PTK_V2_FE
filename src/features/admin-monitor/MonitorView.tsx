"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ApiError, factbookApi } from "@/lib/api";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STAGE_LABELS,
  FEEDBACK_STATUS_LABELS,
} from "@/features/qa-feedback/FeedbackDrawer";
import { formatKrw } from "@/features/studio/ApiCostChip";
import type {
  MonitorConnectivity,
  MonitorCostBucket,
  MonitorLogsResponse,
  MonitorOverview,
  QaFeedback,
  QaFeedbackCategory,
  QaFeedbackStatus,
} from "@/lib/types";

const TOKEN_KEY = "ptk-admin-token";
const OVERVIEW_REFRESH_MS = 30_000;
const CONNECTIVITY_REFRESH_MS = 60_000;

// 상태 색 (good / warning / critical / neutral) — 상태 표시에만 쓴다
const STATUS = { good: "#111111", warn: "#E9501F", bad: "#DC2626", neutral: "#8C8C8C" } as const;
type Level = keyof typeof STATUS;

// 제공사 색: 순서 고정(검증한 범주형 팔레트), 순위가 아니라 제공사에 붙는다
const PROVIDER_COLORS: Record<string, string> = {
  anthropic: "#2a78d6",
  perplexity: "#E9501F",
  apify: "#1baf7a",
  scrapecreators: "#E9501F",
  naver_datalab: "#e87ba4",
  kosis: "#008300",
};

const GRID = "#E5E5E5";
const AXIS = "#8C8C8C";

function readToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function writeToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 저장 못 해도 이번 화면에서는 쓴다 */
  }
}

function asUtc(iso: string): Date {
  return new Date(/([zZ]|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`);
}

function kst(iso: string | null | undefined, withDate = true): string {
  if (!iso) return "-";
  const d = asUtc(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    ...(withDate ? { month: "2-digit", day: "2-digit" } : {}),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function duration(seconds: number | null | undefined): string {
  if (seconds == null) return "-";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}시간 ${m % 60}분`;
  return `${Math.floor(h / 24)}일 ${h % 24}시간`;
}

function bytes(n: number): string {
  const gb = n / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)}GB` : `${Math.round(n / 1024 ** 2)}MB`;
}

function costText(b: MonitorCostBucket): string {
  if (b.calls > 0 && b.unknown_calls === b.calls) return "-";
  return formatKrw(b.cost_krw);
}

function sum(record: Record<string, number>, keys: string[]): number {
  return keys.reduce((acc, k) => acc + (record[k] || 0), 0);
}

function shortDate(d: string): string {
  return d.slice(5).replace("-", "/");
}

// ---------------------------------------------------------------- 패널 부품

function Panel({
  title,
  aside,
  className = "",
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-[8px] border border-line bg-white ${className}`}>
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
        <h2 className="truncate text-[14px] font-semibold text-ink">{title}</h2>
        {aside && <div className="shrink-0 text-[12px] text-ink-subtle">{aside}</div>}
      </header>
      <div className="min-h-0 flex-1 p-4">{children}</div>
    </section>
  );
}

function LevelTag({ level, children }: { level: Level; children: React.ReactNode }) {
  const Icon = level === "good" ? CheckCircle2 : level === "neutral" ? null : level === "warn" ? AlertTriangle : XCircle;
  return (
    <span className="inline-flex items-center gap-1 text-[14px]" style={{ color: STATUS[level] }}>
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {children}
    </span>
  );
}

function Stat({
  title,
  value,
  level,
  note,
  spark,
}: {
  title: string;
  value: string;
  level: Level;
  note: string;
  spark?: number[];
}) {
  return (
    <section className="relative overflow-hidden rounded-[8px] border border-line bg-white">
      <div className="px-4 pb-3 pt-2.5">
        <div className="text-[14px] text-ink-muted">{title}</div>
        <div className="mt-1 text-[24px] font-semibold leading-tight tabular-nums text-ink">
          {value}
        </div>
        <div className="mt-0.5">
          <LevelTag level={level}>{note}</LevelTag>
        </div>
      </div>
      {spark && spark.some((v) => v > 0) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[36px] opacity-60">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={spark.map((v, i) => ({ i, v }))} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
              <Line type="monotone" dataKey="v" stroke="#111111" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function Gauge({ label, pct, detail }: { label: string; pct: number | null; detail: string }) {
  const v = Math.max(0, Math.min(100, pct ?? 0));
  const level: Level = pct == null ? "neutral" : v >= 90 ? "bad" : v >= 75 ? "warn" : "good";
  // 반원 게이지: 180° 호 길이 = πr
  const r = 52;
  const arc = Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 128 74" className="w-full max-w-[160px]" role="img" aria-label={`${label} ${pct ?? "-"}%`}>
        <path d="M 12 66 A 52 52 0 0 1 116 66" fill="none" stroke="#E5E5E5" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M 12 66 A 52 52 0 0 1 116 66"
          fill="none"
          stroke={STATUS[level]}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${(arc * v) / 100} ${arc}`}
        />
        <text x="64" y="62" textAnchor="middle" className="fill-ink" style={{ fontSize: 20, fontWeight: 600 }}>
          {pct == null ? "-" : `${Math.round(v)}%`}
        </text>
      </svg>
      <div className="mt-1 text-[14px] text-ink">{label}</div>
      <div className="text-[12px] text-ink-subtle">{detail}</div>
    </div>
  );
}

function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-surface py-1.5 text-[14px] last:border-b-0">
      <span className="text-ink-muted">{label}</span>
      <span className="min-w-0 truncate text-right tabular-nums text-ink">{children}</span>
    </div>
  );
}

function BarGauge({
  rows,
}: {
  rows: { key: string; label: string; value: number; display: string; color?: string; href?: string }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <Empty>이번 달 기록이 없습니다.</Empty>;
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
            {r.href ? (
              <Link href={r.href} className="truncate text-ink hover:underline">
                {r.label}
              </Link>
            ) : (
              <span className="truncate text-ink">{r.label}</span>
            )}
            <span className="shrink-0 tabular-nums text-ink">{r.display}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-[8px] bg-surface">
            <div
              className="h-full rounded-[8px]"
              style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? "#111111" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="flex h-full min-h-[80px] items-center justify-center text-[14px] text-ink-subtle">{children}</p>;
}

const tooltipStyle = {
  contentStyle: {
    borderRadius: 8,
    border: "1px solid #E5E5E5",
    fontSize: 13,
    boxShadow: "0 4px 12px rgba(0,0,0,0.06)",
  },
  labelStyle: { color: "#111111", fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: "#4A4A4A", padding: 0 },
  cursor: { fill: "rgba(17,17,17,0.04)" },
};

// ---------------------------------------------------------------- 토큰 입력

function TokenGate({ message, onSubmit }: { message: string | null; onSubmit: (t: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="flex min-h-screen items-start justify-center bg-surface pt-32">
      <div className="w-full max-w-[420px] rounded-[8px] border border-line bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-ink" />
          <h1 className="text-[16px] font-semibold">운영 모니터링</h1>
        </div>
        <p className="mb-4 text-[14px] leading-relaxed text-ink-muted">
          서버 <code className="rounded-[8px] bg-surface px-1">.env</code> 의 관리자 토큰(
          <code className="rounded-[8px] bg-surface px-1">ADMIN_TOKEN</code>)을 입력하세요. 이 브라우저에만
          저장됩니다.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) onSubmit(value.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="password"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="관리자 토큰"
            className="h-10 min-w-0 flex-1 rounded-[8px] border border-line bg-surface px-3 text-[14px] focus:border-ink focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="h-10 shrink-0 cursor-pointer rounded-[8px] bg-ink px-4 text-[14px] text-white hover:bg-ink-muted"
          >
            확인
          </button>
        </form>
        {message && <p className="mt-3 text-[14px] text-negative">{message}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 본문

export function MonitorView() {
  const [token, setToken] = useState<string | null>(null);
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  const [overview, setOverview] = useState<MonitorOverview | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [connectivity, setConnectivity] = useState<MonitorConnectivity | null>(null);
  const [checking, setChecking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [openFailure, setOpenFailure] = useState<string | null>(null);
  const [logs, setLogs] = useState<MonitorLogsResponse | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logQuery, setLogQuery] = useState("");
  const [logLines, setLogLines] = useState(200);
  const logQueryRef = useRef(logQuery);
  logQueryRef.current = logQuery;
  const logLinesRef = useRef(logLines);
  logLinesRef.current = logLines;
  const [feedbacks, setFeedbacks] = useState<QaFeedback[]>([]);
  const [feedbacksLoading, setFeedbacksLoading] = useState(false);
  const [fbStatusFilter, setFbStatusFilter] = useState<QaFeedbackStatus | "ALL">("ALL");
  const [fbCategoryFilter, setFbCategoryFilter] = useState<QaFeedbackCategory | "ALL">("ALL");
  const fbStatusRef = useRef(fbStatusFilter);
  fbStatusRef.current = fbStatusFilter;
  const fbCategoryRef = useRef(fbCategoryFilter);
  fbCategoryRef.current = fbCategoryFilter;
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    setToken(readToken());
  }, []);

  const handleAuthError = useCallback((err: unknown): boolean => {
    if (err instanceof ApiError && (err.status === 403 || err.status === 503)) {
      writeToken(null);
      tokenRef.current = null;
      setToken("");
      setOverview(null);
      setConnectivity(null);
      setLogs(null);
      setGateMessage(err.message);
      return true;
    }
    return false;
  }, []);

  const loadOverview = useCallback(async () => {
    const t = tokenRef.current;
    if (!t) return;
    setLoading(true);
    try {
      setOverview(await factbookApi.getMonitorOverview(t));
      setOverviewError(null);
    } catch (err) {
      if (!handleAuthError(err)) {
        setOverviewError(err instanceof Error ? err.message : "현황을 불러오지 못했습니다.");
      }
    } finally {
      setLoading(false);
    }
  }, [handleAuthError]);

  const loadConnectivity = useCallback(async () => {
    const t = tokenRef.current;
    if (!t) return;
    setChecking(true);
    try {
      setConnectivity(await factbookApi.getMonitorConnectivity(t));
    } catch (err) {
      handleAuthError(err);
    } finally {
      setChecking(false);
    }
  }, [handleAuthError]);

  const loadLogs = useCallback(
    async (opts?: { q?: string; lines?: number }) => {
      const t = tokenRef.current;
      if (!t) return;
      const q = opts?.q !== undefined ? opts.q : logQueryRef.current;
      const lines = opts?.lines !== undefined ? opts.lines : logLinesRef.current;
      setLogsLoading(true);
      try {
        setLogs(await factbookApi.getMonitorLogs(t, { q, lines }));
        setLogsError(null);
      } catch (err) {
        if (!handleAuthError(err)) {
          setLogsError(err instanceof Error ? err.message : "로그를 불러오지 못했습니다.");
        }
      } finally {
        setLogsLoading(false);
      }
    },
    [handleAuthError],
  );

  const loadFeedbacks = useCallback(
    async (opts?: {
      status?: QaFeedbackStatus | "ALL";
      category?: QaFeedbackCategory | "ALL";
    }) => {
      const t = tokenRef.current;
      if (!t) return;
      const st = opts?.status !== undefined ? opts.status : fbStatusRef.current;
      const cat = opts?.category !== undefined ? opts.category : fbCategoryRef.current;
      setFeedbacksLoading(true);
      try {
        setFeedbacks(
          await factbookApi.getMonitorFeedbacks(t, {
            status: st === "ALL" ? undefined : st,
            category: cat === "ALL" ? undefined : cat,
          }),
        );
      } catch (err) {
        handleAuthError(err);
      } finally {
        setFeedbacksLoading(false);
      }
    },
    [handleAuthError],
  );

  const handleFeedbackStatusChange = async (
    feedbackId: string,
    nextStatus: QaFeedbackStatus,
  ) => {
    const t = tokenRef.current;
    if (!t) return;
    try {
      const updated = await factbookApi.updateMonitorFeedbackStatus(
        t,
        feedbackId,
        nextStatus,
      );
      setFeedbacks((prev) => prev.map((f) => (f.id === feedbackId ? updated : f)));
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleExportFeedbackCsv = async () => {
    const t = tokenRef.current;
    if (!t) return;
    try {
      const res = await fetch("/api/v1/admin/monitor/qa-feedbacks/export.csv", {
        headers: { "X-Admin-Token": t },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "poc_qa_feedbacks.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      /* 다운로드 실패 무시 */
    }
  };

  useEffect(() => {
    tokenRef.current = token || null;
    if (!token) return;
    void loadOverview();
    void loadConnectivity();
    void loadLogs({ q: "", lines: 200 });
    void loadFeedbacks({ status: "ALL", category: "ALL" });
    const a = window.setInterval(() => void loadOverview(), OVERVIEW_REFRESH_MS);
    const b = window.setInterval(() => void loadConnectivity(), CONNECTIVITY_REFRESH_MS);
    return () => {
      window.clearInterval(a);
      window.clearInterval(b);
    };
  }, [token, loadOverview, loadConnectivity, loadLogs, loadFeedbacks]);

  if (token === null) return null;
  if (!token) {
    return (
      <TokenGate
        message={gateMessage}
        onSubmit={(t) => {
          writeToken(t);
          setGateMessage(null);
          setToken(t);
        }}
      />
    );
  }

  const server = overview?.server;
  const jobs = overview?.jobs;
  const costs = overview?.costs;
  const conn = connectivity?.results ?? [];
  const connBad = conn.filter((r) => !r.ok);
  const failed24h = jobs ? sum(jobs.counts_24h, ["FAILED", "PARTIAL_SUCCESS"]) : 0;
  const stalled = jobs?.running.filter((r) => r.stalled) ?? [];
  const missingKeys = server ? Object.entries(server.api_keys).filter(([, ok]) => !ok).map(([k]) => k) : [];

  const jobSeries = (jobs?.daily_14d ?? []).map((d) => ({
    date: shortDate(d.date),
    완료: d.COMPLETED,
    "일부 실패": d.PARTIAL_SUCCESS,
    실패: d.FAILED,
    취소: d.CANCELLED,
  }));
  const providers = Object.keys(PROVIDER_COLORS).filter((p) =>
    costs?.daily_14d.some((d) => (d.by_provider[p] ?? 0) > 0)
  );
  const costSeries = (costs?.daily_14d ?? []).map((d) => ({
    date: shortDate(d.date),
    ...Object.fromEntries(providers.map((p) => [p, d.by_provider[p] ?? 0])),
  }));
  const providerLabel = (p: string) => costs?.provider_labels[p]?.split(" (")[0] ?? p;
  const history = connectivity?.history ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      <header className="sticky top-0 z-30 h-[52px] border-b border-line bg-white">
        <div className="flex h-full items-center justify-between gap-6 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" className="flex shrink-0 items-center gap-2 text-[14px] font-semibold">
              Division 4
            </Link>
            <span className="text-line">/</span>
            <span className="text-[14px]">운영 모니터링</span>
            {server?.commit && (
              <code className="rounded-[8px] bg-surface px-1.5 py-0.5 text-[12px] text-ink-muted">
                {server.commit.slice(0, 7)}
              </code>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span className="mr-2 hidden items-center gap-1.5 text-[14px] text-ink-muted sm:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${loading || checking ? "bg-emphasis" : "bg-ink"}`} />
              {overview ? `${kst(overview.generated_at)} · 30초마다 갱신` : "불러오는 중"}
            </span>
            <button
              type="button"
              onClick={() => {
                void loadOverview();
                void loadConnectivity();
              }}
              disabled={loading || checking}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-line bg-white px-2.5 text-[14px] text-ink-muted hover:text-ink disabled:cursor-default disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${loading || checking ? "animate-spin" : ""}`} />
              새로고침
            </button>
            <button
              type="button"
              onClick={() => {
                writeToken(null);
                setOverview(null);
                setConnectivity(null);
                setToken("");
              }}
              title="토큰 지우기"
              aria-label="토큰 지우기"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] text-ink-muted hover:bg-line hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-3 p-3 lg:p-4">
        {overviewError && (
          <div className="flex items-center gap-2 rounded-[8px] border border-line bg-surface px-4 py-2.5 text-[14px] text-negative">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {overviewError}
          </div>
        )}

        {/* 1행: 핵심 숫자 */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat
            title="서버"
            value={server ? (server.db.ok ? "UP" : "DB 오류") : "-"}
            level={!server ? "neutral" : server.db.ok ? "good" : "bad"}
            note={server ? `가동 ${duration(server.uptime_seconds)}` : "확인 중"}
          />
          <Stat
            title="외부 API 연결"
            value={connectivity ? `${conn.length - connBad.length} / ${conn.length}` : "-"}
            level={!connectivity ? "neutral" : connBad.length ? "bad" : "good"}
            note={!connectivity ? "점검 중" : connBad.length ? `${connBad.map((r) => r.label.split(" (")[0]).join(", ")} 실패` : "모두 연결됨"}
          />
          <Stat
            title="진행 중 작업"
            value={jobs ? String(jobs.running.length) : "-"}
            level={!jobs ? "neutral" : stalled.length ? "warn" : "good"}
            note={stalled.length ? `${stalled.length}건 10분 넘게 멈춤` : "멈춘 작업 없음"}
          />
          <Stat
            title="24시간 실패"
            value={jobs ? String(failed24h) : "-"}
            level={!jobs ? "neutral" : failed24h ? "bad" : "good"}
            note={jobs ? `전체 ${sum(jobs.counts_24h, Object.keys(jobs.counts_24h))}건 중` : "확인 중"}
          />
          <Stat
            title="오늘 API 비용"
            value={costs ? costText(costs.today) : "-"}
            level="neutral"
            note={costs ? `${costs.today.calls.toLocaleString("ko-KR")}회 호출` : ""}
            spark={costs?.daily_14d.map((d) => d.cost_krw)}
          />
          <Stat
            title="이번 달 API 비용"
            value={costs ? costText(costs.month) : "-"}
            level="neutral"
            note={costs ? `${costs.month.calls.toLocaleString("ko-KR")}회 호출` : ""}
          />
        </div>

        {/* 2행: 추이 */}
        <div className="grid gap-3 xl:grid-cols-2">
          <Panel title="작업 실행 (최근 14일)" aside="끝난 작업 수 · 날짜별">
            <div className="h-[220px]">
              {jobSeries.length === 0 ? (
                <Empty>불러오는 중</Empty>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={jobSeries} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barCategoryGap="28%">
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: AXIS }} tickLine={false} axisLine={{ stroke: GRID }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: AXIS }} tickLine={false} axisLine={false} />
                    <Tooltip {...tooltipStyle} />
                    <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: "#4A4A4A" }} />
                    <Bar dataKey="완료" stackId="s" fill={STATUS.good} stroke="#fff" strokeWidth={1} />
                    <Bar dataKey="일부 실패" stackId="s" fill={STATUS.warn} stroke="#fff" strokeWidth={1} />
                    <Bar dataKey="실패" stackId="s" fill={STATUS.bad} stroke="#fff" strokeWidth={1} />
                    <Bar dataKey="취소" stackId="s" fill={STATUS.neutral} stroke="#fff" strokeWidth={1} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Panel>

          <Panel title="API 비용 (최근 14일)" aside="원화 · 서비스별">
            <div className="h-[220px]">
              {providers.length === 0 ? (
                <Empty>최근 14일 비용 기록이 없습니다.</Empty>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costSeries} margin={{ top: 4, right: 4, bottom: 0, left: 4 }} barCategoryGap="28%">
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: AXIS }} tickLine={false} axisLine={{ stroke: GRID }} />
                    <YAxis
                      tick={{ fontSize: 12, fill: AXIS }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: number) =>
                        v >= 1000 ? `${Number((v / 1000).toFixed(1)).toLocaleString("ko-KR")}천` : String(v)
                      }
                    />
                    <Tooltip {...tooltipStyle} formatter={(v: number, name: string) => [formatKrw(v), providerLabel(name)]} />
                    <Legend
                      iconType="square"
                      iconSize={10}
                      wrapperStyle={{ fontSize: 12, color: "#4A4A4A" }}
                      formatter={(name: string) => providerLabel(name)}
                    />
                    {providers.map((p, i) => (
                      <Bar
                        key={p}
                        dataKey={p}
                        stackId="c"
                        fill={PROVIDER_COLORS[p]}
                        stroke="#fff"
                        strokeWidth={1}
                        radius={i === providers.length - 1 ? [3, 3, 0, 0] : undefined}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Panel>
        </div>

        {/* 3행: 외부 연결 · 서버 */}
        <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
          <Panel
            title="외부 API 응답 시간"
            aside={
              <button
                type="button"
                onClick={() => void loadConnectivity()}
                disabled={checking}
                className="inline-flex cursor-pointer items-center gap-1 text-[12px] text-ink-muted hover:text-ink disabled:cursor-default"
              >
                <RotateCcw className={`h-3 w-3 ${checking ? "animate-spin" : ""}`} />
                {checking ? "점검 중" : connectivity ? `${kst(connectivity.checked_at, false)} 점검 · 1분마다` : "점검"}
              </button>
            }
          >
            {conn.length === 0 ? (
              <Empty>{checking ? "점검 중입니다 (최대 10초)" : "점검 결과가 없습니다."}</Empty>
            ) : (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left text-[12px] text-ink-subtle">
                    <th className="pb-2">서비스</th>
                    <th className="pb-2">상태</th>
                    <th className="w-[40%] pb-2">추이 (최근 {history.length}회)</th>
                    <th className="pb-2 text-right">현재</th>
                  </tr>
                </thead>
                <tbody>
                  {conn.map((r) => {
                    const points = history.map((h, i) => ({ i, v: h.latency_ms[r.key] ?? null }));
                    return (
                      <tr key={r.key} className="border-t border-surface">
                        <td className="py-1.5 pr-3 text-[14px]">{r.label}</td>
                        <td className="py-1.5 pr-3">
                          {r.ok ? (
                            <LevelTag level="good">연결됨</LevelTag>
                          ) : (
                            <span title={r.error ?? ""}>
                              <LevelTag level="bad">{r.error?.split(":")[0] ?? "실패"}</LevelTag>
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 pr-3">
                          <div className="h-[26px]">
                            {points.length > 1 && (
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={points} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
                                  <YAxis hide domain={[0, "dataMax"]} />
                                  <Line
                                    type="monotone"
                                    dataKey="v"
                                    stroke="#111111"
                                    strokeWidth={1.5}
                                    dot={false}
                                    connectNulls={false}
                                    isAnimationActive={false}
                                  />
                                </LineChart>
                              </ResponsiveContainer>
                            )}
                          </div>
                        </td>
                        <td
                          className="py-1.5 text-right text-[14px] font-semibold tabular-nums"
                          style={{ color: !r.ok ? STATUS.bad : r.latency_ms > 3000 ? STATUS.warn : "#111111" }}
                        >
                          {r.ok ? `${r.latency_ms.toLocaleString("ko-KR")}ms` : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="서버" aside={server ? server.app_env : undefined}>
            {!server ? (
              <Empty>불러오는 중</Empty>
            ) : (
              <div className="flex h-full flex-col gap-4">
                <div className="grid grid-cols-2 gap-2">
                  <Gauge
                    label="디스크"
                    pct={server.disk.used_pct}
                    detail={`남은 ${bytes(server.disk.free_bytes)}`}
                  />
                  <Gauge
                    label="메모리"
                    pct={server.memory?.used_pct ?? null}
                    detail={
                      server.memory
                        ? `${bytes(server.memory.available_bytes)} / ${bytes(server.memory.total_bytes)} 남음`
                        : "리눅스 서버에서만 표시"
                    }
                  />
                </div>
                <div>
                  <KV label="DB 응답">
                    {server.db.ok ? (
                      `${server.db.latency_ms}ms`
                    ) : (
                      <span style={{ color: STATUS.bad }}>연결 실패 {server.db.error}</span>
                    )}
                  </KV>
                  <KV label="시작 시각">{kst(server.started_at)}</KV>
                  {server.load_avg && <KV label="부하 (1·5·15분)">{server.load_avg.join(" · ")}</KV>}
                  {missingKeys.length > 0 && (
                    <KV label="API 키 없음">
                      <span style={{ color: STATUS.warn }}>{missingKeys.join(", ")}</span>
                    </KV>
                  )}
                </div>
              </div>
            )}
          </Panel>
        </div>

        {/* 4행: 작업 */}
        <div className="grid gap-3 xl:grid-cols-2">
          <Panel title="진행 중 작업" aside={jobs ? `${jobs.running.length}건` : undefined}>
            {!jobs || jobs.running.length === 0 ? (
              <Empty>진행 중인 작업이 없습니다.</Empty>
            ) : (
              <div className="space-y-3">
                {jobs.running.map((r) => (
                  <div key={r.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="min-w-0 truncate">
                        <Link href={`/projects/${r.project_id}`} className=" hover:underline">
                          {r.project_name}
                        </Link>
                        <span className="ml-2 text-ink-muted">{r.job_label}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-ink-muted">
                        {r.stalled && <LevelTag level="warn">멈춤 </LevelTag>} {duration(r.elapsed_seconds)} · {r.progress_pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-[8px] bg-surface">
                      <div
                        className="h-full rounded-[8px]"
                        style={{ width: `${r.progress_pct}%`, background: r.stalled ? STATUS.warn : "#111111" }}
                      />
                    </div>
                    {r.last_log && <div className="mt-1 truncate text-[12px] text-ink-subtle">{r.last_log}</div>}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="최근 실패 (7일)"
            aside={
              jobs && Object.keys(jobs.avg_duration_seconds_7d).length > 0
                ? `평균 소요 ${Object.entries(jobs.avg_duration_seconds_7d)
                    .map(([k, v]) => `${k === "COLLECTION" ? "수집" : k === "SLIDE_GENERATION" ? "장표" : "내보내기"} ${duration(v)}`)
                    .join(" · ")}`
                : undefined
            }
          >
            {!jobs || jobs.recent_failures.length === 0 ? (
              <Empty>최근 7일 동안 실패한 작업이 없습니다.</Empty>
            ) : (
              <div className="max-h-[260px] divide-y divide-surface overflow-y-auto tabular-nums">
                {jobs.recent_failures.map((f) => {
                  const open = openFailure === f.id;
                  const reason = f.failed_subtasks[0]?.error_message || f.error_message || "원인 기록 없음";
                  return (
                    <div key={f.id}>
                      <button
                        type="button"
                        onClick={() => setOpenFailure(open ? null : f.id)}
                        className="flex w-full cursor-pointer items-start gap-2 py-1.5 text-left text-[12px] hover:bg-surface"
                      >
                        {open ? (
                          <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                        ) : (
                          <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                        )}
                        <span className="shrink-0 tabular-nums text-ink-subtle">{kst(f.finished_at)}</span>
                        <span
                          className="w-[56px] shrink-0 font-semibold"
                          style={{ color: f.status === "FAILED" ? STATUS.bad : STATUS.warn }}
                        >
                          {f.status === "FAILED" ? "FAILED" : "PARTIAL"}
                        </span>
                        <span className={`min-w-0 flex-1 font-sans text-[14px] ${open ? "" : "truncate"}`}>
                          <span className="">{f.project_name}</span>
                          <span className="text-ink-muted"> · {f.job_label} — {reason}</span>
                        </span>
                      </button>
                      {open && (
                        <div className="space-y-1.5 pb-2.5 pl-6 font-sans text-[14px]">
                          {f.error_message && <p style={{ color: STATUS.bad }}>{f.error_message}</p>}
                          {f.failed_subtasks.map((s) => (
                            <p key={s.key} className="break-words text-ink-muted">
                              <span className=" text-ink">{s.label}</span> — {s.error_message || "원인 기록 없음"}
                            </p>
                          ))}
                          <p className="text-[12px] text-ink-subtle">
                            소요 {duration(f.duration_seconds)} ·{" "}
                            <Link href={`/projects/${f.project_id}`} className="hover:text-ink hover:underline">
                              팩트북 열기
                            </Link>
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>

        {/* 5행: 이번 달 비용 분해 */}
        <div className="grid gap-3 xl:grid-cols-2">
          <Panel title="이번 달 비용 · 서비스별">
            <BarGauge
              rows={(costs?.by_provider_month ?? []).map((p) => ({
                key: p.provider,
                label: p.label,
                value: p.cost_krw,
                display: `${costText(p)} · ${p.calls.toLocaleString("ko-KR")}회`,
                color: PROVIDER_COLORS[p.provider] ?? "#111111",
              }))}
            />
          </Panel>
          <Panel title="이번 달 비용 · 팩트북별 상위">
            <BarGauge
              rows={(costs?.top_projects_month ?? []).map((p) => ({
                key: p.project_id,
                label: p.project_name,
                value: p.cost_krw,
                display: costText(p),
                href: `/projects/${p.project_id}`,
              }))}
            />
          </Panel>
        </div>

        {/* 6행: PoC 사용자 피드백 취합 */}
        <Panel
          title="PoC 사용자 피드백 취합"
          aside={`${feedbacks.length}건`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "ALL", label: "전체" },
                  { key: "OPEN", label: "미확인" },
                  { key: "REVIEWED", label: "확인 중" },
                  { key: "RESOLVED", label: "반영 완료" },
                ] as const
              ).map((chip) => {
                const active = fbStatusFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => {
                      setFbStatusFilter(chip.key);
                      void loadFeedbacks({
                        status: chip.key,
                        category: fbCategoryFilter,
                      });
                    }}
                    className={`h-8 cursor-pointer rounded-[8px] border px-2.5 text-[12px] transition-colors ${
                      active
                        ? "border-ink bg-ink text-white"
                        : "border-line bg-surface text-ink-muted hover:text-ink"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}

              <select
                value={fbCategoryFilter}
                onChange={(e) => {
                  const next = e.target.value as QaFeedbackCategory | "ALL";
                  setFbCategoryFilter(next);
                  void loadFeedbacks({ status: fbStatusFilter, category: next });
                }}
                className="h-8 rounded-[8px] border border-line bg-surface px-2.5 text-[12px] text-ink"
              >
                <option value="ALL">전체 유형</option>
                {(Object.keys(FEEDBACK_CATEGORY_LABELS) as QaFeedbackCategory[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {FEEDBACK_CATEGORY_LABELS[key]}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={feedbacksLoading}
                onClick={() => void loadFeedbacks()}
                className="h-8 cursor-pointer rounded-[8px] border border-line bg-white px-3 text-[12px] text-ink hover:bg-surface disabled:opacity-50"
              >
                {feedbacksLoading ? "조회 중..." : "새로고침"}
              </button>
              <button
                type="button"
                onClick={() => void handleExportFeedbackCsv()}
                className="h-8 cursor-pointer rounded-[8px] bg-ink px-3 text-[12px] font-medium text-white hover:bg-ink-muted"
              >
                CSV 다운로드
              </button>
            </div>
          </div>

          {feedbacks.length === 0 ? (
            <Empty>등록된 사용자 피드백이 없습니다.</Empty>
          ) : (
            <div className="max-h-[340px] divide-y divide-surface overflow-y-auto">
              {feedbacks.map((fb) => (
                <div
                  key={fb.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                      <Link
                        href={`/projects/${fb.project_id}`}
                        className="font-semibold text-ink hover:underline"
                      >
                        {fb.project_name}
                      </Link>
                      <span className="rounded border border-line bg-surface px-1.5 py-0.5 text-ink">
                        {fb.scope === "SLIDE" && fb.slide_order
                          ? `장표 ${String(fb.slide_order).padStart(2, "0")}번${fb.slide_type ? ` (${fb.slide_type})` : ""}`
                          : fb.scope === "OVERALL"
                            ? "전반"
                            : FEEDBACK_STAGE_LABELS[fb.stage]}
                      </span>
                      <span className="rounded border border-line bg-white px-1.5 py-0.5 text-ink-muted">
                        {FEEDBACK_CATEGORY_LABELS[fb.category]}
                      </span>
                      <span className="text-ink-subtle tabular-nums">
                        {kst(fb.created_at)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-[14px] text-ink">
                      {fb.content}
                    </p>
                  </div>

                  <select
                    value={fb.status}
                    onChange={(e) =>
                      void handleFeedbackStatusChange(
                        fb.id,
                        e.target.value as QaFeedbackStatus,
                      )
                    }
                    className="h-8 shrink-0 rounded-[8px] border border-line bg-white px-2 text-[12px] text-ink"
                  >
                    {(Object.keys(FEEDBACK_STATUS_LABELS) as QaFeedbackStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {FEEDBACK_STATUS_LABELS[st]}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* 7행: 서버 영구 로그 (422·500·API) */}
        <Panel
          title="서버 영구 로그 (422 · 500 · API)"
          aside={logs ? `${logs.log_file} · ${logs.count}줄` : undefined}
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {[
              { label: "전체", q: "" },
              { label: "422 검증 오류", q: "422" },
              { label: "ERROR / 500", q: "ERROR" },
              { label: "프로젝트 생성", q: "/api/v1/projects" },
            ].map((chip) => {
              const active = logQuery === chip.q;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setLogQuery(chip.q);
                    void loadLogs({ q: chip.q, lines: logLines });
                  }}
                  className={`h-8 cursor-pointer rounded-[8px] border px-2.5 text-[12px] transition-colors ${
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-surface text-ink-muted hover:text-ink"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadLogs({ q: logQuery, lines: logLines });
              }}
              className="flex min-w-[220px] flex-1 items-center gap-1.5"
            >
              <input
                type="text"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="검색어 (예: 422, ValidationError, Traceback)"
                className="h-8 min-w-0 flex-1 rounded-[8px] border border-line bg-surface px-2.5 text-[12px] focus:border-ink focus:bg-white focus:outline-none"
              />
              <select
                value={logLines}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLogLines(next);
                  void loadLogs({ q: logQuery, lines: next });
                }}
                className="h-8 rounded-[8px] border border-line bg-surface px-2 text-[12px] text-ink"
              >
                <option value={100}>100줄</option>
                <option value={200}>200줄</option>
                <option value={500}>500줄</option>
              </select>
              <button
                type="submit"
                disabled={logsLoading}
                className="h-8 shrink-0 cursor-pointer rounded-[8px] border border-line bg-white px-3 text-[12px] text-ink hover:bg-surface disabled:opacity-50"
              >
                {logsLoading ? "조회 중..." : "조회"}
              </button>
            </form>
          </div>
          {logsError ? (
            <Empty>{logsError}</Empty>
          ) : !logs || logs.lines.length === 0 ? (
            <Empty>조건에 일치하는 서버 로그가 없습니다.</Empty>
          ) : (
            <div className="max-h-[360px] overflow-auto rounded-[8px] bg-[#141414] p-3 font-mono text-[12px] leading-relaxed text-[#E5E7EB]">
              {logs.lines.map((line, idx) => {
                const isErr = /ERROR|Traceback|500|422 ValidationError/.test(line);
                const isWarn = !isErr && /WARNING|422/.test(line);
                return (
                  <div
                    key={`${idx}-${line.slice(0, 24)}`}
                    className={`whitespace-pre-wrap break-all ${
                      isErr ? "text-[#FCA5A5]" : isWarn ? "text-[#FCD34D]" : ""
                    }`}
                  >
                    {line}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </main>
    </div>
  );
}
