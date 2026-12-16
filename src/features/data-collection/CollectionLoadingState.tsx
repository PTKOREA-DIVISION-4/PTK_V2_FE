"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { JobStatusResponse, SourceFacetCounts } from "@/lib/types";

function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(safe / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/**
 * 작업이 이미 끝났는데(취소·실패·중단) 하위 항목이 '대기/진행 중'으로 남아 있으면 실제로는 멈춘 것이다.
 * 그대로 그리면 스피너가 계속 돌아 진행 중으로 오해하므로 '실패(중단)'로 본다.
 */
export function effectiveSubtaskStatus(
  jobStatus: string,
  isCollecting: boolean,
  subtaskStatus: string
): string {
  if (!isCollecting && jobStatus !== "RUNNING" && jobStatus !== "PENDING" &&
      (subtaskStatus === "RUNNING" || subtaskStatus === "PENDING")) {
    return "FAILED";
  }
  return subtaskStatus;
}

// 6개 원천이 동시에 수집되므로 4줄로는 원천별 진행이 바로 밀려난다
const LIVE_LOG_LINES = 8;

export function CollectionProgressPanel({
  job,
  facets,
  isCollecting,
  expanded,
  onToggleExpand,
  actions,
}: {
  job: JobStatusResponse;
  facets: SourceFacetCounts;
  isCollecting: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  actions: React.ReactNode;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showLogs, setShowLogs] = useState(false);

  useEffect(() => {
    if (!isCollecting) {
      setElapsedSec(0);
      return;
    }
    const startMs = Date.now();
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isCollecting, job.id]);

  const completedSubtasks = job.subtasks.filter((s) => s.status === "COMPLETED").length;
  const failedSubtasks = job.subtasks.filter(
    (s) => effectiveSubtaskStatus(job.status, isCollecting, s.status) === "FAILED"
  );
  const totalSubtasks = job.subtasks.length;

  const badgeMeta = isCollecting
    ? { tone: "slate" as const, label: "자료 수집 중" }
    : job.status === "COMPLETED"
      ? { tone: "teal" as const, label: "수집 완료" }
      : job.status === "PARTIAL_SUCCESS"
        ? { tone: "amber" as const, label: `부분 완료 (${failedSubtasks.length}개 재시도 권장)` }
        : job.status === "FAILED"
          ? { tone: "coral" as const, label: "수집 오류" }
          : job.status === "CANCELLED"
            ? { tone: "amber" as const, label: `수집 중단 (${failedSubtasks.length}개 재수집 필요)` }
            : { tone: "slate" as const, label: "수집 대기" };

  return (
    <section
      aria-busy={isCollecting}
      className="overflow-hidden rounded-[8px] border border-line bg-white"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {isCollecting ? (
            <span className="inline-flex shrink-0 items-center gap-2 rounded-[8px] border border-line bg-surface px-2.5 py-1 text-[14px] font-semibold text-ink">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
              자료 수집 중
            </span>
          ) : (
            <StatusBadge tone={badgeMeta.tone} dot>
              {badgeMeta.label}
            </StatusBadge>
          )}

          <div className="flex flex-wrap items-center gap-2 text-[14px] text-ink">
            <span>
              진행률{" "}
              <strong className="font-semibold tabular-nums text-ink">
                {job.progress_pct}%
              </strong>
            </span>
            {totalSubtasks > 0 && (
              <>
                <span className="text-line">|</span>
                <span className="text-[14px] text-ink-muted tabular-nums">
                  단계 <strong>{completedSubtasks}</strong>/{totalSubtasks}
                </span>
              </>
            )}
            {isCollecting && (
              <>
                <span className="text-line">|</span>
                <span className="inline-flex items-center gap-1 rounded-[8px] bg-surface px-2 py-0.5 text-[14px] text-ink-muted tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  {formatElapsed(elapsedSec)}
                </span>
              </>
            )}
            <span className="text-line">|</span>
            <span className="text-[14px] text-ink-muted tabular-nums">
              총 원문 <strong>{facets.total}</strong>건 · 승인{" "}
              <strong className="text-ink">
                {facets.by_review_status.APPROVED ?? 0}
              </strong>
              건 · 대기{" "}
              <strong className="text-ink">
                {facets.by_review_status.PENDING ?? 0}
              </strong>
              건
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-2.5 text-[14px] text-ink-muted hover:bg-surface cursor-pointer"
          >
            세부 작업
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* Overall Progress Bar */}
      {isCollecting && (
        <div className="h-0.5 w-full bg-surface">
          <div
            className="h-full bg-ink transition-all duration-300"
            style={{ width: `${Math.max(4, job.progress_pct)}%` }}
          />
        </div>
      )}

      {/* Subtasks Grid & Optional Logs */}
      {expanded && (
        <div className="space-y-3 border-t border-line bg-surface px-4 py-3.5">
          <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {job.subtasks.map((st) => {
              const status = effectiveSubtaskStatus(job.status, isCollecting, st.status);
              const isRun = status === "RUNNING";
              const isDone = status === "COMPLETED";
              const isFail = status === "FAILED";
              const stoppedEarly = isFail && st.status !== "FAILED";

              return (
                <div
                  key={st.id}
                  className={`flex flex-col justify-between gap-2 rounded-[8px] border px-3 py-2.5 transition-colors ${
                    isFail
                      ? "border-line bg-surface"
                      : isRun
                        ? "border-ink/40 bg-white"
                        : isDone
                          ? "border-line bg-white"
                          : "border-line bg-surface/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
                        {isDone ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ink" />
                        ) : isRun ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-muted" />
                        ) : isFail ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-negative" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                        )}
                        <span className="truncate">{st.label}</span>
                      </div>

                      {stoppedEarly ? (
                        <p className="mt-1 line-clamp-2 text-[14px] text-negative">
                          작업이 중단되어 끝나지 않았습니다. 다시 수집해 주세요.
                        </p>
                      ) : st.error_message ? (
                        <p className="mt-1 line-clamp-2 text-[14px] text-negative">
                          {st.error_message}
                        </p>
                      ) : isDone ? (
                        <p className="mt-1 text-[14px] text-ink-muted tabular-nums">
                          {st.collected_count}건 확인
                        </p>
                      ) : isRun ? (
                        <p className="mt-1 text-[14px] text-ink-muted">
                          진행 중
                        </p>
                      ) : (
                        <p className="mt-1 text-[14px] text-ink-subtle">
                          대기
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-[14px] font-semibold tabular-nums ${
                        isRun
                          ? "text-ink"
                          : isDone
                            ? "text-ink"
                            : isFail
                              ? "text-negative"
                              : "text-ink-subtle"
                      }`}
                    >
                      {st.progress_pct}%
                    </span>
                  </div>

                  {/* Mini subtask bar */}
                  <div className="h-1 w-full overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isRun
                          ? "bg-ink-muted"
                          : isDone
                            ? "bg-ink"
                            : isFail
                              ? "bg-negative"
                              : "bg-line"
                      }`}
                      style={{
                        width: `${isRun ? Math.max(15, st.progress_pct) : st.progress_pct}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {job.logs.length > 0 && (
            <div className="rounded-[8px] border border-line bg-white">
              <button
                type="button"
                onClick={() => setShowLogs((prev) => !prev)}
                className="flex w-full items-center justify-between px-3.5 py-2 text-[13px] font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <span>상세 진행 기록 ({job.logs.length}건)</span>
                {showLogs ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showLogs && (
                <ul className="space-y-1 border-t border-line px-3.5 py-2.5 text-[13px] text-ink-muted tabular-nums">
                  {job.logs.slice(-LIVE_LOG_LINES).map((line, i, arr) => {
                    const isNewest = i === arr.length - 1;
                    return (
                      <li
                        key={`${i}-${line.slice(0, 24)}`}
                        className={`truncate ${
                          isNewest && isCollecting ? "font-medium text-ink" : ""
                        }`}
                      >
                        {line}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function SourcesTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-[8px] border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-2.5">
        <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
          <span>자료를 불러오는 중입니다. 확인된 항목부터 아래 목록에 표시됩니다.</span>
        </div>
      </div>

      <table className="w-full text-left text-[14px]">
        <thead className="border-b border-line bg-surface text-[14px] font-semibold text-ink-muted">
          <tr>
            <th className="w-10 px-4 py-3" />
            <th className="w-36 whitespace-nowrap px-3 py-3">목차</th>
            <th className="w-36 whitespace-nowrap px-3 py-3">채널</th>
            <th className="px-3 py-3">제목 · 핵심 인용문</th>
            <th className="w-20 whitespace-nowrap px-3 py-3">감성</th>
            <th className="w-28 whitespace-nowrap px-3 py-3">상태</th>
            <th className="w-28 whitespace-nowrap px-3 py-3">수집일</th>
            <th className="w-36 whitespace-nowrap px-4 py-3 text-right">검수 액션</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {Array.from({ length: rows }).map((_, idx) => (
            <tr key={idx} className="bg-white">
              <td className="px-4 py-3.5 text-center">
                <div className="mx-auto h-4 w-4 rounded-[6px] bg-surface" />
              </td>
              <td className="px-3 py-3.5">
                <div className="h-5 w-20 rounded-[6px] bg-surface" />
              </td>
              <td className="px-3 py-3.5">
                <div className="h-5 w-24 rounded-[6px] bg-surface" />
              </td>
              <td className="px-3 py-3.5 space-y-2">
                <div
                  className="h-4 rounded-[6px] bg-surface"
                  style={{ width: `${72 - (idx % 3) * 10}%` }}
                />
                <div
                  className="h-3 rounded-[6px] bg-surface/70"
                  style={{ width: `${55 + (idx % 2) * 15}%` }}
                />
              </td>
              <td className="px-3 py-3.5">
                <div className="h-5 w-12 rounded-[6px] bg-surface" />
              </td>
              <td className="px-3 py-3.5">
                <div className="h-5 w-16 rounded-[6px] bg-surface" />
              </td>
              <td className="px-3 py-3.5">
                <div className="h-4 w-16 rounded-[6px] bg-surface" />
              </td>
              <td className="px-4 py-3.5 text-right">
                <div className="ml-auto h-6 w-24 rounded-[6px] bg-surface" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SourcesRefreshingBanner() {
  return (
    <div className="rounded-[8px] border border-line bg-surface px-4 py-2.5">
      <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
        <span>최신 자료를 다시 확인하고 있습니다. 새 항목은 아래 목록에 반영됩니다.</span>
      </div>
    </div>
  );
}

export function DataLabSkeleton() {
  const barWidths = [68, 84, 52, 74];
  return (
    <div className="space-y-4">
      <div className="flex items-center rounded-[8px] border border-line bg-surface px-4 py-2.5 text-[14px] font-medium text-ink">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
          검색 및 쇼핑 추이 데이터를 불러오는 중입니다.
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[8px] border border-line bg-white p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="h-4 w-56 rounded-[6px] bg-surface" />
            <div className="h-3 w-32 rounded-[6px] bg-surface/70" />
          </div>
          <div className="flex h-52 items-end gap-2 rounded-[8px] border border-line bg-surface/40 p-4">
            {[42, 58, 51, 76, 65, 88, 72, 94, 68, 79, 85, 62].map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-[6px] bg-surface"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>

        <div className="rounded-[8px] border border-line bg-white p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="h-4 w-52 rounded-[6px] bg-surface" />
            <div className="h-3 w-40 rounded-[6px] bg-surface/70" />
          </div>
          <div className="flex h-52 flex-col justify-center gap-4 rounded-[8px] border border-line bg-surface/40 p-4">
            {barWidths.map((w, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-4 w-24 rounded-[6px] bg-surface" />
                <div
                  className="h-5 rounded-[6px] bg-surface"
                  style={{ width: `${w}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-[8px] border border-line bg-white p-4 space-y-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-8 w-full rounded-[6px] bg-surface" />
        ))}
      </div>
    </div>
  );
}

export function SnsTop5Skeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center rounded-[8px] border border-line bg-surface px-4 py-2.5 text-[14px] font-medium text-ink">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
          공식 SNS 주요 게시물을 불러오는 중입니다.
        </span>
      </div>

      <div className="overflow-hidden rounded-[8px] border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line bg-surface/60 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="h-5 w-16 rounded-[6px] bg-surface" />
            <div className="h-5 w-32 rounded-[6px] bg-surface" />
          </div>
          <div className="h-5 w-28 rounded-[6px] bg-surface" />
        </div>

        <div className="grid gap-3.5 p-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col overflow-hidden rounded-[8px] border border-line bg-white"
            >
              <div className="flex items-center justify-between border-b border-line bg-surface/50 px-3.5 py-2">
                <div className="h-4 w-24 rounded-[6px] bg-surface" />
                <div className="h-4 w-16 rounded-[6px] bg-surface" />
              </div>
              <div className="p-3.5 space-y-2.5">
                <div className="aspect-[16/9] w-full rounded-[6px] bg-surface" />
                <div className="h-3.5 w-5/6 rounded-[6px] bg-surface" />
                <div className="h-3.5 w-2/3 rounded-[6px] bg-surface/70" />
                <div className="flex items-center justify-between border-t border-line pt-2.5">
                  <div className="h-3.5 w-28 rounded-[6px] bg-surface" />
                  <div className="h-3.5 w-16 rounded-[6px] bg-surface" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
