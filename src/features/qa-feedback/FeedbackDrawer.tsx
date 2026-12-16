"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { factbookApi } from "@/lib/api";
import type {
  ProjectBundle,
  QaFeedback,
  QaFeedbackCategory,
  QaFeedbackScope,
  QaFeedbackStage,
  QaFeedbackStatus,
  SlideDraft,
} from "@/lib/types";

export const FEEDBACK_CATEGORY_LABELS: Record<QaFeedbackCategory, string> = {
  FACT_ERROR: "수치·팩트 오류",
  COPY_TONE: "문구·톤 수정",
  LAYOUT_CHART: "표·차트·레이아웃",
  DATA_MISSING: "수집 누락·노이즈",
  UX_REQUEST: "기능·UX 개선",
  OTHER: "기타",
};

export const FEEDBACK_STAGE_LABELS: Record<QaFeedbackStage, string> = {
  HOME: "대시보드",
  WIZARD: "새 프로젝트 생성",
  COLLECT: "자료·수집 풀",
  REVIEW: "장표 스튜디오",
  OVERVIEW: "전체 모아보기",
  EXPORT: "사전 QC·출력",
};

export const FEEDBACK_STATUS_LABELS: Record<QaFeedbackStatus, string> = {
  OPEN: "미확인",
  REVIEWED: "확인 중",
  RESOLVED: "반영 완료",
};

function formatTime(iso: string): string {
  const utcIso = /([zZ]|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`;
  const d = new Date(utcIso);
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

export function FeedbackDrawer({
  open,
  onClose,
  bundle,
  stage,
  selectedSlide,
}: {
  open: boolean;
  onClose: () => void;
  bundle?: ProjectBundle | null;
  stage: QaFeedbackStage;
  selectedSlide?: SlideDraft;
}) {
  const { pushToast } = useToast();
  const projectId = bundle?.project.id ?? null;
  const hasSlideContext = Boolean(projectId) && stage === "REVIEW" && Boolean(selectedSlide);

  const [scope, setScope] = useState<QaFeedbackScope>(
    hasSlideContext ? "SLIDE" : projectId ? "STAGE" : "OVERALL"
  );
  const [category, setCategory] = useState<QaFeedbackCategory>("FACT_ERROR");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<QaFeedback[]>([]);

  useEffect(() => {
    if (!open) return;
    setScope(
      projectId && stage === "REVIEW" && selectedSlide
        ? "SLIDE"
        : projectId
          ? "STAGE"
          : "OVERALL"
    );
  }, [open, projectId, stage, selectedSlide?.id]);

  const loadFeedbacks = useCallback(async () => {
    setLoading(true);
    try {
      const list = projectId
        ? await factbookApi.listProjectFeedbacks(projectId)
        : await factbookApi.listGlobalFeedbacks();
      setItems(list);
    } catch {
      /* 목록 로드 실패 시 빈 상태 유지 */
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!open) return;
    void loadFeedbacks();
  }, [open, loadFeedbacks]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (trimmed.length < 2) {
      pushToast({
        tone: "warning",
        title: "수정 희망사항이나 피드백 내용을 입력해 주세요.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const created = projectId
        ? await factbookApi.createProjectFeedback(projectId, {
            scope,
            stage,
            slide_id: scope === "SLIDE" ? selectedSlide?.id ?? null : null,
            slide_order: scope === "SLIDE" ? selectedSlide?.slide_order ?? null : null,
            slide_type: scope === "SLIDE" ? selectedSlide?.slide_type ?? null : null,
            section_code: scope === "SLIDE" ? selectedSlide?.section_code ?? null : null,
            category,
            content: trimmed,
          })
        : await factbookApi.createGlobalFeedback({
            scope,
            stage,
            category,
            content: trimmed,
          });
      setItems((prev) => [created, ...prev]);
      setContent("");
      pushToast({
        tone: "success",
        title: "피드백이 등록되었습니다.",
        description: "취합 목록에 바로 저장되었습니다.",
      });
    } catch (err) {
      pushToast({
        tone: "warning",
        title: "피드백 등록에 실패했습니다.",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (feedbackId: string) => {
    try {
      if (projectId) {
        await factbookApi.deleteProjectFeedback(projectId, feedbackId);
      } else {
        await factbookApi.deleteGlobalFeedback(feedbackId);
      }
      setItems((prev) => prev.filter((item) => item.id !== feedbackId));
      pushToast({
        tone: "info",
        title: "피드백을 삭제했습니다.",
      });
    } catch {
      pushToast({
        tone: "warning",
        title: "피드백을 삭제하지 못했습니다.",
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[440px] flex-col border-l border-line bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">피드백 작성</h2>
            <p className="text-[13px] text-ink-muted">
              현재 위치가 자동 기록되며 운영팀에 바로 취합됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-muted hover:bg-surface hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 border-b border-line p-5">
          {/* 대상 범위 */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-ink-muted">
              대상 영역
            </span>
            <div className="flex flex-wrap gap-1.5">
              {hasSlideContext && selectedSlide && (
                <button
                  type="button"
                  onClick={() => setScope("SLIDE")}
                  className={`rounded-[8px] border px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                    scope === "SLIDE"
                      ? "border-ink bg-ink font-medium text-white"
                      : "border-line bg-surface text-ink-muted hover:text-ink"
                  }`}
                >
                  현재 장표 ({String(selectedSlide.slide_order).padStart(2, "0")}번)
                </button>
              )}
              <button
                type="button"
                onClick={() => setScope("STAGE")}
                className={`rounded-[8px] border px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                  scope === "STAGE"
                    ? "border-ink bg-ink font-medium text-white"
                    : "border-line bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                현재 단계 ({FEEDBACK_STAGE_LABELS[stage]})
              </button>
              <button
                type="button"
                onClick={() => setScope("OVERALL")}
                className={`rounded-[8px] border px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                  scope === "OVERALL"
                    ? "border-ink bg-ink font-medium text-white"
                    : "border-line bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                {projectId ? "프로젝트 전반" : "서비스 전반"}
              </button>
            </div>
            {scope === "SLIDE" && selectedSlide && (
              <p className="truncate text-[12px] text-ink-subtle">
                {selectedSlide.title}
              </p>
            )}
          </div>

          {/* 유형 선택 */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-ink-muted">
              피드백 유형
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(FEEDBACK_CATEGORY_LABELS) as QaFeedbackCategory[]).map(
                (key) => {
                  const active = category === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCategory(key)}
                      className={`rounded-[8px] border px-2.5 py-1 text-[13px] transition-colors cursor-pointer ${
                        active
                          ? "border-emphasis-line bg-emphasis-soft font-medium text-emphasis"
                          : "border-line bg-white text-ink-muted hover:text-ink"
                      }`}
                    >
                      {FEEDBACK_CATEGORY_LABELS[key]}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* 내용 */}
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-ink-muted">
              수정 희망사항 · 의견
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="예: 공식몰 할인가와 정가가 반대로 들어가 있어요. / 이 표는 막대 차트로 보이면 좋겠습니다."
              className="w-full rounded-[8px] border border-line bg-white p-3 text-[14px] leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-9 w-full rounded-[8px] bg-ink text-[14px] font-medium text-white hover:bg-ink-muted disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "등록 중..." : "피드백 등록"}
          </button>
        </form>

        {/* 등록된 피드백 목록 */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-ink">
              {projectId ? "이 프로젝트의 피드백" : "최근 피드백"} ({items.length})
            </h3>
          </div>

          {loading ? (
            <p className="text-[13px] text-ink-muted">불러오는 중...</p>
          ) : items.length === 0 ? (
            <p className="rounded-[8px] border border-line bg-surface p-4 text-center text-[13px] text-ink-muted">
              아직 등록된 피드백이 없습니다.
            </p>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const isCurrentSlide =
                  selectedSlide && item.slide_id === selectedSlide.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-[8px] border p-3 ${
                      isCurrentSlide
                        ? "border-emphasis-line bg-emphasis-soft/35"
                        : "border-line bg-surface/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                        <span className="rounded bg-white px-1.5 py-0.5 font-medium text-ink border border-line">
                          {item.scope === "SLIDE" && item.slide_order
                            ? `장표 ${String(item.slide_order).padStart(2, "0")}번`
                            : item.scope === "OVERALL"
                              ? "전반"
                              : FEEDBACK_STAGE_LABELS[item.stage]}
                        </span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-ink-muted border border-line">
                          {FEEDBACK_CATEGORY_LABELS[item.category]}
                        </span>
                        <span className="text-ink-subtle">
                          {FEEDBACK_STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        title="삭제"
                        className="rounded p-1 text-ink-subtle hover:bg-white hover:text-negative cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
                      {item.content}
                    </p>
                    <p className="mt-1.5 text-[12px] text-ink-subtle tabular-nums">
                      {formatTime(item.created_at)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
