"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  RotateCcw,
} from "lucide-react";
import { ApiError, factbookApi } from "@/lib/api";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatKrw } from "@/features/studio/ApiCostChip";
import type { MonitorConnectivity, MonitorCostBucket, MonitorOverview } from "@/lib/types";

const TOKEN_KEY = "ptk-admin-token";
const REFRESH_MS = 30_000;

const STATUS_LABEL: Record<string, string> = {
  PENDING: "대기",
  RUNNING: "진행 중",
  COMPLETED: "완료",
  PARTIAL_SUCCESS: "일부 실패",
  FAILED: "실패",
  CANCELLED: "취소",
};

const KEY_LABEL: Record<string, string> = {
  perplexity: "Perplexity",
  anthropic: "Claude",
  scrapecreators: "ScrapeCreators",
  apify: "Apify",
  naver_datalab: "네이버",
  kosis: "KOSIS",
};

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

function kstDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = asUtc(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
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
  if (m < 60) return `${m}분 ${s % 60}초`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}시간 ${m % 60}분`;
  return `${Math.floor(h / 24)}일 ${h % 24}시간`;
}

function bytes(n: number): string {
  const gb = n / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)}GB` : `${Math.round(n / 1024 ** 2)}MB`;
}

function costText(b: MonitorCostBucket): string {
  if (b.calls > 0 && b.unknown_calls === b.calls) return "금액 확인 못 함";
  return formatKrw(b.cost_krw);
}

function sum(record: Record<string, number>, keys: string[]): number {
  return keys.reduce((acc, k) => acc + (record[k] || 0), 0);
}

// ---------------------------------------------------------------- 작은 부품

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-[#E5E5E5] pt-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold tracking-tight text-[#111111]">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Meter({ pct }: { pct: number | null | undefined }) {
  const v = Math.max(0, Math.min(100, pct ?? 0));
  const color = v >= 90 ? "bg-[#DC2626]" : v >= 75 ? "bg-[#C26B00]" : "bg-[#111111]";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F0F0F0]">
      <div className={`h-full ${color}`} style={{ width: `${v}%` }} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-[14px]">
      <span className="shrink-0 text-[#6B6B6B]">{label}</span>
      <span className="min-w-0 text-right text-[#111111]">{children}</span>
    </div>
  );
}

function Th({ children, right = false }: { children: React.ReactNode; right?: boolean }) {
  return (
    <th
      className={`whitespace-nowrap border-b border-[#E5E5E5] px-3 py-2 text-[13px] font-medium text-[#6B6B6B] ${
        right ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  right = false,
  className = "",
}: {
  children: React.ReactNode;
  right?: boolean;
  className?: string;
}) {
  return (
    <td
      className={`border-b border-[#F0F0F0] px-3 py-2.5 align-top text-[14px] text-[#111111] ${
        right ? "text-right tabular-nums" : ""
      } ${className}`}
    >
      {children}
    </td>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-[14px] text-[#8C8C8C]">{children}</p>;
}

// ---------------------------------------------------------------- 토큰 입력

function TokenGate({ message, onSubmit }: { message: string | null; onSubmit: (t: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="mx-auto mt-24 w-full max-w-[420px] px-6">
      <div className="mb-5 flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-[#111111]" />
        <h1 className="text-[20px] font-bold tracking-tight">운영 모니터링</h1>
      </div>
      <p className="mb-4 text-[14px] leading-relaxed text-[#4A4A4A]">
        서버 <code className="rounded-[4px] bg-[#F5F5F5] px-1">.env</code> 의 관리자 토큰(
        <code className="rounded-[4px] bg-[#F5F5F5] px-1">ADMIN_TOKEN</code>)을 입력하세요. 이 브라우저에만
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
          className="h-10 min-w-0 flex-1 rounded-[8px] border border-[#D4D4D4] bg-[#FAFAFA] px-3 text-[15px] focus:border-[#111111] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          className="h-10 shrink-0 cursor-pointer rounded-[8px] bg-[#111111] px-4 text-[15px] font-medium text-white hover:bg-[#262626]"
        >
          확인
        </button>
      </form>
      {message && <p className="mt-3 text-[14px] text-[#DC2626]">{message}</p>}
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
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    const saved = readToken();
    setToken(saved || "");
  }, []);

  const handleAuthError = useCallback((err: unknown): boolean => {
    if (err instanceof ApiError && (err.status === 403 || err.status === 503)) {
      writeToken(null);
      tokenRef.current = null;
      setToken("");
      setOverview(null);
      setConnectivity(null);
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

  useEffect(() => {
    tokenRef.current = token || null;
    if (!token) return;
    void loadOverview();
    void loadConnectivity();
    const id = window.setInterval(() => void loadOverview(), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [token, loadOverview, loadConnectivity]);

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

  const conn = connectivity?.results ?? [];
  const connBad = conn.filter((r) => !r.ok);
  const jobs = overview?.jobs;
  const failed24h = jobs ? sum(jobs.counts_24h, ["FAILED", "PARTIAL_SUCCESS"]) : 0;
  const stalled = jobs?.running.filter((r) => r.stalled) ?? [];
  const maxDaily = Math.max(1, ...(overview?.costs.daily_14d.map((d) => d.cost_krw) ?? [0]));

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#111111]">
      <div className="h-[2px] w-full shrink-0 bg-[#E9501F]" />
      <header className="sticky top-0 z-30 h-[60px] border-b border-[#E5E5E5] bg-white">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-6 px-6 lg:px-10">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 text-[16px] font-bold tracking-tight text-[#111111]"
            >
              Division 4
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E9501F]" />
            </Link>
            <span className="text-[15px] font-medium text-[#4A4A4A]">운영 모니터링</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[13px] text-[#8C8C8C] sm:inline">
              {overview ? `${kstDateTime(overview.generated_at)} 기준 · 30초마다 갱신` : "불러오는 중"}
            </span>
            <button
              type="button"
              onClick={() => {
                void loadOverview();
                void loadConnectivity();
              }}
              disabled={loading || checking}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] px-3 text-[15px] font-medium text-[#4A4A4A] hover:bg-[#F5F5F5] hover:text-[#111111] disabled:cursor-default disabled:opacity-50"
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
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] px-3 text-[15px] font-medium text-[#4A4A4A] hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              <LogOut className="h-3.5 w-3.5" />
              토큰 지우기
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-8 lg:px-10">
        <div className="mb-6 flex items-center gap-3">
          <Link href="/" className="text-[#8C8C8C] hover:text-[#111111]" aria-label="문서 목록으로">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-[22px] font-bold tracking-tight">운영 모니터링</h1>
        </div>

        {overviewError && (
          <div className="mb-6 flex items-center gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[14px] text-[#DC2626]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {overviewError}
          </div>
        )}

        {/* 한 줄 요약 */}
        <div className="mb-8 grid grid-cols-2 divide-[#E5E5E5] rounded-[12px] border border-[#E5E5E5] md:grid-cols-5 md:divide-x">
          {[
            {
              label: "서버",
              value: overview ? (overview.server.db.ok ? "정상" : "DB 연결 실패") : "-",
              tone: overview && !overview.server.db.ok ? "text-[#DC2626]" : "",
              sub: overview ? `가동 ${duration(overview.server.uptime_seconds)}` : "",
            },
            {
              label: "외부 API 연결",
              value: connectivity ? (connBad.length ? `${connBad.length}곳 실패` : "모두 정상") : checking ? "점검 중" : "-",
              tone: connBad.length ? "text-[#DC2626]" : "",
              sub: connectivity ? `${conn.length}곳 점검` : "",
            },
            {
              label: "진행 중 작업",
              value: jobs ? `${jobs.running.length}건` : "-",
              tone: stalled.length ? "text-[#C26B00]" : "",
              sub: stalled.length ? `${stalled.length}건 10분 넘게 멈춤` : "",
            },
            {
              label: "24시간 실패",
              value: jobs ? `${failed24h}건` : "-",
              tone: failed24h ? "text-[#DC2626]" : "",
              sub: jobs ? `전체 ${sum(jobs.counts_24h, Object.keys(jobs.counts_24h))}건 중` : "",
            },
            {
              label: "오늘 API 비용",
              value: overview ? costText(overview.costs.today) : "-",
              tone: "",
              sub: overview ? `이번 달 ${costText(overview.costs.month)}` : "",
            },
          ].map((item) => (
            <div key={item.label} className="px-5 py-4">
              <div className="text-[13px] text-[#6B6B6B]">{item.label}</div>
              <div className={`mt-1 text-[20px] font-bold tracking-tight tabular-nums ${item.tone}`}>
                {item.value}
              </div>
              <div className="mt-0.5 h-[18px] text-[13px] text-[#8C8C8C]">{item.sub}</div>
            </div>
          ))}
        </div>

        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <Section
            title="외부 API 연결"
            aside={
              <button
                type="button"
                onClick={() => void loadConnectivity()}
                disabled={checking}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#D4D4D4] px-3 text-[14px] font-medium hover:bg-[#F5F5F5] disabled:cursor-default disabled:opacity-50"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
                {checking ? "점검 중" : "다시 점검"}
              </button>
            }
          >
            <p className="mb-2 text-[13px] text-[#8C8C8C]">
              서버 컨테이너 안에서 각 서비스 주소로 접속해 봅니다. 응답이 오면 정상입니다.
              {connectivity && ` 마지막 점검 ${kstDateTime(connectivity.checked_at)}`}
            </p>
            {conn.length === 0 ? (
              <Empty>{checking ? "점검 중입니다 (최대 10초)" : "점검 결과가 없습니다."}</Empty>
            ) : (
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <Th>서비스</Th>
                    <Th>상태</Th>
                    <Th right>응답 시간</Th>
                  </tr>
                </thead>
                <tbody>
                  {conn.map((r) => (
                    <tr key={r.key}>
                      <Td>{r.label}</Td>
                      <Td>
                        {r.ok ? (
                          <StatusBadge tone="teal" dot>
                            연결됨
                          </StatusBadge>
                        ) : (
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge tone="coral" dot>
                              실패
                            </StatusBadge>
                            <span className="text-[13px] text-[#DC2626]">{r.error}</span>
                          </div>
                        )}
                      </Td>
                      <Td right className={r.latency_ms > 3000 ? "text-[#C26B00]" : ""}>
                        {r.latency_ms.toLocaleString("ko-KR")}ms
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section title="서버 상태">
            {!overview ? (
              <Empty>불러오는 중</Empty>
            ) : (
              <div className="divide-y divide-[#F0F0F0]">
                <Row label="배포 버전">
                  {overview.server.commit ? (
                    <code className="text-[13px]">{overview.server.commit.slice(0, 7)}</code>
                  ) : (
                    "-"
                  )}
                  <span className="ml-2 text-[13px] text-[#8C8C8C]">{overview.server.app_env}</span>
                </Row>
                <Row label="시작 시각">
                  {kstDateTime(overview.server.started_at)} ({duration(overview.server.uptime_seconds)})
                </Row>
                <Row label="DB">
                  {overview.server.db.ok ? (
                    `응답 ${overview.server.db.latency_ms}ms`
                  ) : (
                    <span className="text-[#DC2626]">연결 실패 {overview.server.db.error}</span>
                  )}
                </Row>
                <div className="py-2">
                  <div className="mb-1.5 flex justify-between text-[14px]">
                    <span className="text-[#6B6B6B]">디스크</span>
                    <span className="tabular-nums">
                      {overview.server.disk.used_pct ?? "-"}% · 남은 {bytes(overview.server.disk.free_bytes)}
                    </span>
                  </div>
                  <Meter pct={overview.server.disk.used_pct} />
                </div>
                {overview.server.memory && (
                  <div className="py-2">
                    <div className="mb-1.5 flex justify-between text-[14px]">
                      <span className="text-[#6B6B6B]">메모리</span>
                      <span className="tabular-nums">
                        {overview.server.memory.used_pct}% · 남은 {bytes(overview.server.memory.available_bytes)} /{" "}
                        {bytes(overview.server.memory.total_bytes)}
                      </span>
                    </div>
                    <Meter pct={overview.server.memory.used_pct} />
                  </div>
                )}
                {overview.server.load_avg && (
                  <Row label="부하 (1·5·15분)">
                    <span className="tabular-nums">{overview.server.load_avg.join(" · ")}</span>
                  </Row>
                )}
                <div className="flex flex-wrap items-center gap-1.5 py-2.5">
                  <span className="mr-2 text-[14px] text-[#6B6B6B]">API 키</span>
                  {Object.entries(overview.server.api_keys).map(([k, ok]) => (
                    <StatusBadge key={k} tone={ok ? "slate" : "amber"} dot>
                      {KEY_LABEL[k] ?? k}
                      {ok ? "" : " 없음"}
                    </StatusBadge>
                  ))}
                </div>
              </div>
            )}
          </Section>
        </div>

        <div className="mt-10 space-y-10">
          <Section title="진행 중 작업">
            {!jobs || jobs.running.length === 0 ? (
              <Empty>진행 중인 작업이 없습니다.</Empty>
            ) : (
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <Th>팩트북</Th>
                    <Th>작업</Th>
                    <Th right>진행률</Th>
                    <Th right>경과</Th>
                    <Th>마지막 기록</Th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.running.map((r) => (
                    <tr key={r.id}>
                      <Td>
                        <Link href={`/projects/${r.project_id}`} className="hover:underline">
                          {r.project_name}
                        </Link>
                      </Td>
                      <Td>
                        <span className="mr-2">{r.job_label}</span>
                        {r.stalled && (
                          <StatusBadge tone="amber" dot>
                            10분 넘게 멈춤
                          </StatusBadge>
                        )}
                      </Td>
                      <Td right>{r.progress_pct}%</Td>
                      <Td right>{duration(r.elapsed_seconds)}</Td>
                      <Td className="text-[#4A4A4A]">{r.last_log ?? "-"}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section
            title="최근 실패 (7일)"
            aside={
              jobs && Object.keys(jobs.avg_duration_seconds_7d).length > 0 ? (
                <span className="text-[13px] text-[#8C8C8C]">
                  평균 소요{" "}
                  {Object.entries(jobs.avg_duration_seconds_7d)
                    .map(([k, v]) => `${k === "COLLECTION" ? "수집" : k === "SLIDE_GENERATION" ? "장표" : "내보내기"} ${duration(v)}`)
                    .join(" · ")}
                </span>
              ) : null
            }
          >
            {!jobs || jobs.recent_failures.length === 0 ? (
              <Empty>최근 7일 동안 실패한 작업이 없습니다.</Empty>
            ) : (
              <div className="divide-y divide-[#F0F0F0] border-y border-[#E5E5E5]">
                {jobs.recent_failures.map((f) => {
                  const open = openFailure === f.id;
                  const first = f.failed_subtasks[0]?.error_message || f.error_message || "원인 기록 없음";
                  return (
                    <div key={f.id}>
                      <button
                        type="button"
                        onClick={() => setOpenFailure(open ? null : f.id)}
                        className="flex w-full cursor-pointer items-start gap-3 px-1 py-3 text-left hover:bg-[#FAFAFA]"
                      >
                        {open ? (
                          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[#8C8C8C]" />
                        ) : (
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#8C8C8C]" />
                        )}
                        <span className="w-[92px] shrink-0 text-[14px] tabular-nums text-[#6B6B6B]">
                          {kstDateTime(f.finished_at)}
                        </span>
                        <StatusBadge tone={f.status === "FAILED" ? "coral" : "amber"}>
                          {STATUS_LABEL[f.status] ?? f.status}
                        </StatusBadge>
                        <span className="min-w-0 flex-1">
                          <span className="text-[14px] font-medium">
                            {f.project_name} · {f.job_label}
                          </span>
                          {!open && (
                            <span className="mt-0.5 block truncate text-[13px] text-[#6B6B6B]">
                              {f.failed_subtasks.length > 0 && `${f.failed_subtasks.map((s) => s.label).join(", ")} — `}
                              {first}
                            </span>
                          )}
                        </span>
                      </button>
                      {open && (
                        <div className="space-y-2 pb-4 pl-[136px] pr-2 text-[14px]">
                          {f.error_message && <p className="text-[#DC2626]">{f.error_message}</p>}
                          {f.failed_subtasks.map((s) => (
                            <div key={s.key}>
                              <span className="font-medium">{s.label}</span>
                              <p className="mt-0.5 break-words text-[#4A4A4A]">{s.error_message || "원인 기록 없음"}</p>
                            </div>
                          ))}
                          <div className="flex gap-4 text-[13px] text-[#8C8C8C]">
                            <span>소요 {duration(f.duration_seconds)}</span>
                            <Link href={`/projects/${f.project_id}`} className="hover:text-[#111111] hover:underline">
                              팩트북 열기
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          <Section title="출처·단계별 실패율 (7일)">
            {!jobs || jobs.sources_7d.length === 0 ? (
              <Empty>최근 7일 동안 실행된 작업이 없습니다.</Empty>
            ) : (
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <Th>출처·단계</Th>
                    <Th right>실패 / 실행</Th>
                    <Th>마지막 실패 원인</Th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.sources_7d.map((s) => (
                    <tr key={s.subtask_key}>
                      <Td className="whitespace-nowrap">{s.label}</Td>
                      <Td right className={s.failed ? "font-semibold text-[#DC2626]" : "text-[#6B6B6B]"}>
                        {s.failed} / {s.total}
                      </Td>
                      <Td className="text-[#4A4A4A]">
                        {s.last_error ? (
                          <>
                            <span className="mr-2 text-[13px] text-[#8C8C8C]">{kstDateTime(s.last_failed_at)}</span>
                            {s.last_error}
                          </>
                        ) : (
                          "-"
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section
            title="API 비용"
            aside={
              overview ? (
                <span className="text-[13px] text-[#8C8C8C]">
                  오늘 {costText(overview.costs.today)} · 이번 달 {costText(overview.costs.month)} (
                  {overview.costs.month.calls.toLocaleString("ko-KR")}회 호출)
                </span>
              ) : null
            }
          >
            {!overview ? (
              <Empty>불러오는 중</Empty>
            ) : (
              <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr_1fr]">
                <div>
                  <h3 className="mb-3 text-[14px] font-medium text-[#6B6B6B]">최근 14일</h3>
                  <div className="flex h-[140px] items-end gap-1.5">
                    {overview.costs.daily_14d.map((d) => (
                      <div
                        key={d.date}
                        className="group relative flex h-full flex-1 flex-col justify-end"
                        title={`${d.date} ${formatKrw(d.cost_krw)}`}
                      >
                        <div
                          className="w-full rounded-t-[3px] bg-[#111111] group-hover:bg-[#E9501F]"
                          style={{ height: `${Math.max(d.cost_krw > 0 ? 3 : 0, (d.cost_krw / maxDaily) * 100)}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 flex justify-between text-[12px] text-[#8C8C8C]">
                    <span>{overview.costs.daily_14d[0]?.date.slice(5)}</span>
                    <span>최고 {formatKrw(maxDaily)}</span>
                    <span>{overview.costs.daily_14d.at(-1)?.date.slice(5)}</span>
                  </div>
                </div>
                <div>
                  <h3 className="mb-1 text-[14px] font-medium text-[#6B6B6B]">이번 달 서비스별</h3>
                  {overview.costs.by_provider_month.length === 0 ? (
                    <Empty>기록 없음</Empty>
                  ) : (
                    <div className="divide-y divide-[#F0F0F0]">
                      {overview.costs.by_provider_month.map((p) => (
                        <Row key={p.provider} label={p.label}>
                          <span className="tabular-nums">{costText(p)}</span>
                        </Row>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="mb-1 text-[14px] font-medium text-[#6B6B6B]">이번 달 팩트북별 상위</h3>
                  {overview.costs.top_projects_month.length === 0 ? (
                    <Empty>기록 없음</Empty>
                  ) : (
                    <div className="divide-y divide-[#F0F0F0]">
                      {overview.costs.top_projects_month.map((p) => (
                        <Row
                          key={p.project_id}
                          label={p.project_name}
                        >
                          <span className="tabular-nums">{costText(p)}</span>
                        </Row>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Section>
        </div>
      </main>
    </div>
  );
}
