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
import type { JobStatusResponse } from "@/lib/types";

function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(safe / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${m}:${s}`;
}

const STAGE_SHORT_LABELS: Record<string, string> = {
  classify_facts: "자료 분류 · 정리",
  init_blueprint: "표지 · 목차 구성",
  batch_overview_own: "자사 · 신제품",
  batch_own_channels: "자사 채널 · 언론",
  batch_market: "시장 · 수요 분석",
  batch_comp_core: "경쟁사 비교",
  batch_comp_mkt: "경쟁 SNS · 언론",
  batch_comp_mkt_brands: "경쟁 마케팅 상세",
  batch_consumer_voc: "소비자 반응 · VOC",
  batch_consumer_bench: "트렌드 · 성공 사례",
  gap_fill: "누락 항목 보완",
  batch_summary_qc: "핵심 요약 · 전략",
  polish_layout: "문체 · 레이아웃 정리",
};

function cleanStageLabel(subtaskKey: string, label: string): string {
  return STAGE_SHORT_LABELS[subtaskKey] ?? label.replace(/\s*AI\s*합성/g, " 구성").trim();
}

export function SlideGenerationMonitor({
  job,
  slideCount,
  mode,
}: {
  job: JobStatusResponse;
  slideCount: number;
  mode: "full" | "banner";
}) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  const isRunning = job.status === "RUNNING" || job.status === "PENDING";

  useEffect(() => {
    if (!isRunning) {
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
  }, [isRunning, job.id]);

  const completedCount = job.subtasks.filter((s) => s.status === "COMPLETED").length;
  const totalCount = Math.max(1, job.subtasks.length);
  const pct = isRunning
    ? Math.max(6, Math.min(99, job.progress_pct || Math.round((completedCount / totalCount) * 100)))
    : 100;
  const latestLog = job.logs[job.logs.length - 1] ?? "장표 구성을 준비하고 있습니다.";

  if (mode === "banner") {
    return (
      <div className="shrink-0 border-b border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-line bg-white px-2.5 py-0.5 text-[14px] font-semibold text-ink">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
              장표 구성 중
            </span>
            <span className="text-[14px] font-semibold tabular-nums text-ink">
              {pct}%
            </span>
            <span className="text-[14px] text-ink-muted tabular-nums">
              단계 {completedCount}/{job.subtasks.length} · 장표 {slideCount}장
            </span>
            <span className="inline-flex items-center gap-1 rounded-[6px] bg-white px-2 py-0.5 text-[13px] text-ink-muted tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {formatElapsed(elapsedSec)}
            </span>
            <span className="hidden truncate text-[13px] text-ink-muted xl:inline tabular-nums">
              {latestLog}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-line bg-white px-2.5 py-1 text-[13px] font-medium text-ink hover:bg-surface cursor-pointer"
          >
            {expanded ? "단계 접기" : "단계 보기"}
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {expanded && (
          <div className="border-t border-line bg-white px-4 py-3">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
              {job.subtasks.map((st) => {
                const done = st.status === "COMPLETED";
                const running = st.status === "RUNNING";
                const failed = st.status === "FAILED";
                return (
                  <div
                    key={st.id}
                    className={`rounded-[8px] border px-2.5 py-1.5 text-[13px] ${
                      done
                        ? "border-line bg-white"
                        : running
                          ? "border-ink/40 bg-white"
                          : "border-line bg-surface/60"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ink" />
                      ) : running ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-muted" />
                      ) : failed ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-negative" />
                      ) : (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-line" />
                      )}
                      <span className="truncate font-medium text-ink">
                        {cleanStageLabel(st.subtask_key, st.label)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Full-stage loading view when initial blueprint slides are still assembling
  return (
    <div className="mx-auto flex w-full max-w-[980px] flex-col gap-5 p-6">
      <div className="overflow-hidden rounded-[8px] border border-line bg-white">
        <div className="h-1 w-full overflow-hidden bg-surface">
          <div
            className="h-full bg-ink transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-line bg-surface">
                <Loader2 className="h-4.5 w-4.5 animate-spin text-ink-muted" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold text-ink">
                  장표 구성 중 ({pct}%)
                </h2>
                <p className="text-[14px] text-ink-muted">
                  표지와 목차를 먼저 구성한 뒤 각 파트를 순서대로 채웁니다.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-surface px-2.5 py-1 text-[14px] text-ink-muted tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {formatElapsed(elapsedSec)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {job.subtasks.map((st) => {
              const done = st.status === "COMPLETED";
              const running = st.status === "RUNNING";
              return (
                <div
                  key={st.id}
                  className={`rounded-[8px] border p-2.5 transition-colors ${
                    done
                      ? "border-line bg-white"
                      : running
                        ? "border-ink/40 bg-white"
                        : "border-line bg-surface/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ink" />
                    ) : running ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-muted" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-line" />
                    )}
                    <span className="text-[13px] font-medium tabular-nums text-ink-muted">
                      {done ? "완료" : running ? "진행 중" : "대기"}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[14px] font-medium leading-snug text-ink">
                    {cleanStageLabel(st.subtask_key, st.label)}
                  </p>
                </div>
              );
            })}
          </div>

          {job.logs.length > 0 && (
            <div className="mt-4 rounded-[8px] border border-line bg-surface/50">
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
                <div className="space-y-1 border-t border-line bg-white px-3.5 py-2.5 text-[13px] text-ink-muted tabular-nums">
                  {job.logs.slice(-4).map((line, i) => (
                    <p key={i} className="truncate leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 16:9 Slide Placeholder */}
      <div className="flex aspect-[16/9] w-full flex-col justify-between rounded-[8px] border border-line bg-white p-6">
        <div>
          <div className="h-4 w-36 rounded-[6px] bg-surface" />
          <div className="mt-3 h-7 w-2/3 rounded-[6px] bg-surface" />
          <div className="mt-3 h-12 w-full rounded-[6px] bg-surface/70" />
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="h-20 rounded-[6px] bg-surface" />
            <div className="h-20 rounded-[6px] bg-surface" />
            <div className="h-20 rounded-[6px] bg-surface" />
          </div>
          <div className="mt-4 h-32 rounded-[6px] bg-surface/60" />
        </div>
        <p className="text-center text-[13px] text-ink-subtle">
          장표 구성이 완료되면 이 영역에 바로 표시됩니다.
        </p>
      </div>
    </div>
  );
}
