"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCheck, ChevronLeft, ChevronRight, Layers, RotateCcw } from "lucide-react";
import { AsyncActionButton } from "@/components/ui/AsyncActionButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  RightInspector,
  type InspectorTab,
} from "@/features/fact-review/RightInspector";
import { SlideCanvas, SlideDiffContext } from "@/features/fact-review/SlideCanvas";
import {
  buildPreviewSlide,
  computeSlideDiff,
  type DiffPreviewMode,
} from "@/features/fact-review/slideDiff";
import {
  clearSlideStyles,
  getSlideStyleMap,
  SlideFormatToolbar,
  withUpdatedSlideStyle,
  type ElementStyleOverride,
  type SelectedSlot,
} from "@/features/fact-review/SlideFormatToolbar";
import { SlideGenerationMonitor } from "@/features/fact-review/SlideGenerationMonitor";
import { useFactbookStore } from "@/lib/store";
import {
  SECTION_LABELS,
  SECTION_ORDER,
  type ProjectBundle,
  type SectionCode,
  type SlideDraft,
  type SummarySplitMode,
} from "@/lib/types";

const LazySlideThumb = React.memo(function LazySlideThumb({
  slide,
  bundle,
}: {
  slide: SlideDraft;
  bundle: ProjectBundle;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "320px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const isDark = slide.slide_type === "COVER" || slide.slide_type === "SECTION_DIVIDER";

  return (
    <div
      ref={hostRef}
      className={`pointer-events-none select-none h-full w-full overflow-hidden ${
        isDark ? "bg-ink" : "bg-white"
      }`}
    >
      {visible ? (
        <SlideCanvas slide={slide} bundle={bundle} thumbnail />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-2">
          <span
            className={`line-clamp-2 text-[12px] ${
              isDark ? "text-white/70" : "text-ink-subtle"
            }`}
          >
            {slide.title}
          </span>
        </div>
      )}
    </div>
  );
});

export function FactReviewStudio({
  bundle,
  selectedSlideId,
  onSelectSlide,
  onGoToExport,
  onGoToCollection,
}: {
  bundle: ProjectBundle;
  selectedSlideId: string;
  onSelectSlide: (slideId: string) => void;
  onGoToExport: () => void;
  onGoToCollection: () => void;
}) {
  const {
    updateSlide,
    switchSummarySplit,
    approveSectionSlides,
    generateSlides,
    decideCommentDiff,
  } = useFactbookStore();
  const { pushToast } = useToast();

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("EVIDENCE");
  const [focusedFactId, setFocusedFactId] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
  const [undoStack, setUndoStack] = useState<Partial<SlideDraft>[]>([]);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [diffMode, setDiffMode] = useState<DiffPreviewMode>("after");
  const [recentlyAppliedSlots, setRecentlyAppliedSlots] = useState<Set<string>>(
    () => new Set()
  );
  const appliedTimerRef = useRef<number | null>(null);

  const sortedSlides = useMemo(
    () => [...bundle.slides].sort((a, b) => a.slide_order - b.slide_order),
    [bundle.slides]
  );

  const currentIdx = Math.max(
    0,
    sortedSlides.findIndex((s) => s.id === selectedSlideId)
  );
  const currentSlide: SlideDraft | undefined =
    sortedSlides[currentIdx] ?? sortedSlides[0];

  useEffect(() => {
    if (
      sortedSlides.length > 0 &&
      !sortedSlides.some((s) => s.id === selectedSlideId)
    ) {
      onSelectSlide(sortedSlides[0].id);
    }
  }, [sortedSlides, selectedSlideId, onSelectSlide]);

  useEffect(() => {
    setSelectedSlot(null);
    setUndoStack([]);
    setSaveStatus("idle");
    setRecentlyAppliedSlots(new Set());
  }, [selectedSlideId]);

  const rawDiff = currentSlide
    ? bundle.active_comment_diffs[currentSlide.id]
    : undefined;
  const activeDiff = rawDiff?.status === "PREVIEW_READY" ? rawDiff : undefined;

  useEffect(() => {
    if (activeDiff) {
      setDiffMode("after");
    }
  }, [activeDiff?.comment_id]);

  useEffect(() => {
    return () => {
      if (appliedTimerRef.current) {
        window.clearTimeout(appliedTimerRef.current);
      }
    };
  }, []);

  const computedDiff = useMemo(
    () => (activeDiff ? computeSlideDiff(activeDiff) : null),
    [activeDiff]
  );

  const canvasSlide = useMemo(() => {
    if (!currentSlide) return undefined;
    if (!activeDiff) return currentSlide;
    return buildPreviewSlide(currentSlide, activeDiff, diffMode);
  }, [currentSlide, activeDiff, diffMode]);

  const diffContextValue = useMemo(() => {
    if (activeDiff && computedDiff) {
      return {
        mode: diffMode,
        changedSlotKeys: computedDiff.changedSlotKeys,
        beforeBySlot: computedDiff.beforeBySlot,
      };
    }
    if (recentlyAppliedSlots.size > 0) {
      return {
        mode: "after" as const,
        changedSlotKeys: new Set<string>(),
        beforeBySlot: {},
        recentlyAppliedSlots,
      };
    }
    return null;
  }, [activeDiff, computedDiff, diffMode, recentlyAppliedSlots]);

  const handleMarkApplied = useCallback((_slots: Set<string>) => {
    if (appliedTimerRef.current) {
      window.clearTimeout(appliedTimerRef.current);
      appliedTimerRef.current = null;
    }
    setRecentlyAppliedSlots(new Set());
  }, []);

  const handlePatchSlide = useCallback(
    async (patch: Partial<SlideDraft>) => {
      if (!currentSlide) return;
      const snapshot: Partial<SlideDraft> = {};
      if ("title" in patch) snapshot.title = currentSlide.title;
      if ("headcopy" in patch) snapshot.headcopy = currentSlide.headcopy;
      if ("kpi_cards" in patch) snapshot.kpi_cards = currentSlide.kpi_cards;
      if ("bullets" in patch) snapshot.bullets = currentSlide.bullets;
      if ("table" in patch) snapshot.table = currentSlide.table;
      if ("as_is_to_be" in patch) snapshot.as_is_to_be = currentSlide.as_is_to_be;
      if ("footnote" in patch) snapshot.footnote = currentSlide.footnote;
      if ("visual_assets" in patch) snapshot.visual_assets = currentSlide.visual_assets;
      setUndoStack((prev) => [...prev.slice(-24), snapshot]);
      setSaveStatus("saving");
      try {
        await updateSlide(bundle.project.id, currentSlide.id, patch);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("idle");
        pushToast({
          tone: "error",
          title: "슬라이드 변경사항 저장에 실패했습니다.",
        });
      }
    },
    [bundle.project.id, currentSlide, pushToast, updateSlide]
  );

  const handleUndo = useCallback(async () => {
    if (!currentSlide || undoStack.length === 0) return;
    const prevPatch = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setSaveStatus("saving");
    try {
      await updateSlide(bundle.project.id, currentSlide.id, prevPatch);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("idle");
    }
  }, [bundle.project.id, currentSlide, undoStack, updateSlide]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          void handleUndo();
        }
        return;
      }
      if (e.key === "ArrowLeft" && currentIdx > 0) {
        e.preventDefault();
        onSelectSlide(sortedSlides[currentIdx - 1].id);
      } else if (
        e.key === "ArrowRight" &&
        currentIdx < sortedSlides.length - 1
      ) {
        e.preventDefault();
        onSelectSlide(sortedSlides[currentIdx + 1].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIdx, handleUndo, sortedSlides, onSelectSlide, undoStack.length]);

  const approvedCount = sortedSlides.filter(
    (s) => s.review_status === "APPROVED"
  ).length;
  const unapprovedCount = sortedSlides.length - approvedCount;

  const groupedSlides = useMemo(() => {
    const map = new Map<SectionCode, SlideDraft[]>();
    SECTION_ORDER.forEach((sec) => map.set(sec, []));
    sortedSlides.forEach((sl) => {
      const list = map.get(sl.section_code) ?? [];
      list.push(sl);
      map.set(sl.section_code, list);
    });
    return map;
  }, [sortedSlides]);

  const handleSplitSwitch = (mode: SummarySplitMode) => {
    if (bundle.project.summary_split_mode === mode) return;
    switchSummarySplit(bundle.project.id, mode);
    pushToast({
      tone: "info",
      title: `5. 현황 요약 분할을 '${mode === "SPLIT_2" ? "2장 요약" : "4장 요약"}'으로 전환했습니다.`,
    });
  };

  const handleApproveAndNext = () => {
    if (!currentSlide) return;
    updateSlide(bundle.project.id, currentSlide.id, {
      review_status: "APPROVED",
    });

    const nextSlide = sortedSlides[currentIdx + 1];
    if (nextSlide) {
      onSelectSlide(nextSlide.id);
      pushToast({
        tone: "success",
        title: `슬라이드 ${currentSlide.slide_order} 확정 → 다음 장표`,
      });
    } else {
      pushToast({
        tone: "success",
        title: "마지막 장표까지 확정 완료! 사전 QC · 출력으로 이동합니다.",
      });
      onGoToExport();
    }
  };

  const isGeneratingSlides =
    bundle.slide_gen_job?.status === "RUNNING" ||
    bundle.slide_gen_job?.status === "PENDING";

  const handleSelectFact = (factId: string) => {
    setFocusedFactId(factId);
    setInspectorTab("EVIDENCE");
  };

  if (sortedSlides.length === 0 || !currentSlide) {
    if (isGeneratingSlides && bundle.slide_gen_job) {
      return (
        <div className="min-h-[calc(100vh-102px)] overflow-y-auto bg-surface">
          <SlideGenerationMonitor
            job={bundle.slide_gen_job}
            slideCount={0}
            mode="full"
          />
        </div>
      );
    }

    return (
      <div className="mx-auto flex max-w-lg flex-col items-center justify-center py-24 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-[8px] border border-line bg-white text-ink">
          <Layers className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-[16px] font-semibold text-ink">
          아직 생성된 슬라이드 초안이 없습니다
        </h2>
        <p className="mt-1.5 text-[14px] text-ink-muted">
          먼저 자료·수집 풀에서 승인된 자료를 확인하거나, 바로 0~5장 초안을 생성해 보세요.
        </p>
        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={onGoToCollection}
            className="h-9 rounded-[8px] border border-line bg-white px-4 text-[14px] text-ink hover:bg-surface cursor-pointer"
          >
            자료·수집 풀 보기
          </button>
          <AsyncActionButton
            variant="primary"
            size="md"
            loadingText="슬라이드 초안 생성 중..."
            onAction={async () => {
              await generateSlides(
                bundle.project.id,
                bundle.project.summary_split_mode
              );
            }}
          >
            장표 초안 생성하기
          </AsyncActionButton>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 bg-surface lg:h-[calc(100vh-102px)] lg:grid-cols-[248px_minmax(0,1fr)_380px]">
      {/* LEFT THUMBNAIL STRIP */}
      <aside className="border-b border-line bg-white px-2.5 py-2.5 lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="space-y-3 pb-4">
          {SECTION_ORDER.map((sec) => {
            const secSlides = groupedSlides.get(sec) ?? [];
            const secUnapproved = secSlides.filter(
              (s) => s.review_status !== "APPROVED"
            ).length;

            return (
              <div key={sec}>
                <div className="mb-1.5 flex items-center justify-between px-0.5">
                  <span className="text-[14px] text-ink-subtle">
                    {SECTION_LABELS[sec]}
                  </span>
                  {secSlides.length > 0 && secUnapproved > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const cnt = approveSectionSlides(bundle.project.id, sec);
                        pushToast({
                          tone: "success",
                          title: `${SECTION_LABELS[sec]} ${cnt}개 장표 일괄 확정`,
                        });
                      }}
                      className="inline-flex items-center gap-0.5 text-[12px] text-ink-muted hover:text-ink cursor-pointer"
                      title="섹션 전체 확정"
                    >
                      <CheckCheck className="h-3 w-3" />
                      확정
                    </button>
                  )}
                </div>

                {sec === "5_SUMMARY_CONCLUSION" && (
                  <div className="mb-2 grid grid-cols-2 rounded-[8px] border border-line bg-surface p-0.5">
                    {(["SPLIT_2", "SPLIT_4"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => handleSplitSwitch(mode)}
                        className={`rounded-[8px] py-0.5 text-[12px] transition-colors cursor-pointer ${
                          bundle.project.summary_split_mode === mode
                            ? "bg-white text-ink"
                            : "text-ink-muted"
                        }`}
                      >
                        {mode === "SPLIT_2" ? "요약 2장" : "요약 4장"}
                      </button>
                    ))}
                  </div>
                )}

                {secSlides.length === 0 ? (
                  <div className="rounded-[8px] border border-dashed border-emphasis-line bg-emphasis-soft px-2 py-1.5 text-[14px] text-emphasis">
                    장표 누락
                  </div>
                ) : (
                  secSlides.map((sl) => {
                    const active = sl.id === currentSlide.id;
                    const stateCls =
                      sl.review_status === "APPROVED"
                        ? "border-line text-ink"
                        : sl.review_status === "COMMENT_APPLIED"
                          ? "border-emphasis-line text-emphasis"
                          : "border-line text-ink-muted";
                    const stateLabel =
                      sl.review_status === "APPROVED"
                        ? "확정"
                        : sl.review_status === "COMMENT_APPLIED"
                          ? "AI"
                          : "초안";

                    const isDarkThumb =
                      sl.slide_type === "COVER" || sl.slide_type === "SECTION_DIVIDER";
                    return (
                      <div
                        key={sl.id}
                        className="mb-2 grid grid-cols-[18px_1fr] gap-1.5"
                      >
                        <span className="pt-0.5 text-right text-[12px] tabular-nums text-ink-subtle">
                          {sl.slide_order}
                        </span>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectSlide(sl.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectSlide(sl.id);
                            }
                          }}
                          title={sl.title}
                          className={`relative aspect-[16/9] w-full overflow-hidden rounded-[8px] text-left transition-all cursor-pointer ${
                            isDarkThumb ? "bg-ink" : "bg-white"
                          } ${
                            active
                              ? "border border-transparent ring-2 ring-emphasis"
                              : isDarkThumb
                                ? "border border-ink hover:border-emphasis"
                                : "border border-line hover:border-ink-subtle"
                          }`}
                        >
                          <LazySlideThumb slide={sl} bundle={bundle} />
                          <span
                            className={`absolute right-1 bottom-1 z-10 rounded-[8px] border bg-white/95 px-1.5 py-[1px] text-[12px] whitespace-nowrap ${stateCls}`}
                          >
                            {stateLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* CENTER CANVAS STAGE + BOTTOM BAR */}
      <section className="flex min-w-0 min-h-0 flex-col bg-surface">
        {isGeneratingSlides && bundle.slide_gen_job && (
          <SlideGenerationMonitor
            job={bundle.slide_gen_job}
            slideCount={sortedSlides.length}
            mode="banner"
          />
        )}
        <SlideFormatToolbar
          slide={currentSlide}
          isEditMode={isEditMode}
          onToggleEditMode={() => setIsEditMode((v) => !v)}
          selectedSlot={selectedSlot}
          styleMap={getSlideStyleMap(currentSlide)}
          onChangeStyle={(slotKey, stylePatch) => {
            const curMap = getSlideStyleMap(currentSlide);
            const nextEntry: ElementStyleOverride = {
              ...(curMap[slotKey] || {}),
              ...stylePatch,
            };
            if (!nextEntry.bgColor) delete nextEntry.bgColor;
            void handlePatchSlide({
              visual_assets: withUpdatedSlideStyle(currentSlide, slotKey, nextEntry),
            });
          }}
          onResetStyle={() => {
            if (selectedSlot) {
              void handlePatchSlide({
                visual_assets: withUpdatedSlideStyle(currentSlide, selectedSlot.key, null),
              });
            } else {
              void handlePatchSlide({
                visual_assets: clearSlideStyles(currentSlide),
              });
            }
          }}
          onAddTableRow={() => {
            if (!currentSlide.table) return;
            const colCount = Math.max(1, currentSlide.table.headers.length);
            const newRow = Array.from({ length: colCount }, (_, i) =>
              i === 0 ? "신규 항목" : "-"
            );
            void handlePatchSlide({
              table: {
                headers: currentSlide.table.headers,
                rows: [...currentSlide.table.rows, newRow],
              },
            });
          }}
          onRemoveTableRow={() => {
            if (!currentSlide.table || currentSlide.table.rows.length <= 1) return;
            void handlePatchSlide({
              table: {
                headers: currentSlide.table.headers,
                rows: currentSlide.table.rows.slice(0, -1),
              },
            });
          }}
          canUndo={undoStack.length > 0}
          onUndo={() => void handleUndo()}
          saveStatus={saveStatus}
        />

        {activeDiff && computedDiff && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-2">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center rounded-[12px] bg-[#F1F5F9] p-1">
                {(
                  [
                    { key: "before", label: "수정 전" },
                    { key: "after", label: "수정 후" },
                  ] as const
                ).map((tab) => {
                  const active = diffMode === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setDiffMode(tab.key)}
                      className={`rounded-[9px] px-4 py-1 text-[14px] transition-all cursor-pointer ${
                        active
                          ? "bg-white font-semibold text-[#0F172A] shadow-sm"
                          : "font-medium text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[13px] text-ink-muted tabular-nums">
                변경된 영역 {computedDiff.entries.length}곳 강조 중
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  decideCommentDiff(
                    bundle.project.id,
                    currentSlide.id,
                    activeDiff.comment_id,
                    "REVERT"
                  );
                  pushToast({
                    tone: "info",
                    title: "AI 수정 제안을 취소하고 원본을 유지했습니다.",
                  });
                }}
                className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-line bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                원복
              </button>

              <button
                type="button"
                onClick={() => {
                  const count = computedDiff.entries.length;
                  decideCommentDiff(
                    bundle.project.id,
                    currentSlide.id,
                    activeDiff.comment_id,
                    "APPLY"
                  );
                  handleMarkApplied(new Set());
                  pushToast({
                    tone: "success",
                    title: `AI 수정안이 확정되었습니다 (${count}곳 반영)`,
                  });
                }}
                className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-ink px-3.5 text-[13px] font-medium text-white hover:bg-ink-muted cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                확정
              </button>
            </div>
          </div>
        )}

        <div
          onClick={() => setSelectedSlot(null)}
          className="flex flex-1 min-h-0 items-center justify-center overflow-hidden p-4 lg:p-5"
        >
          <SlideDiffContext.Provider value={diffContextValue}>
            <SlideCanvas
              slide={canvasSlide ?? currentSlide}
              bundle={bundle}
              onSelectFact={handleSelectFact}
              onSelectSlide={onSelectSlide}
              isEditMode={isEditMode && !activeDiff}
              selectedSlotKey={selectedSlot?.key ?? null}
              onSelectSlot={setSelectedSlot}
              onPatchSlide={(patch) => void handlePatchSlide(patch)}
              styleMap={getSlideStyleMap(currentSlide)}
            />
          </SlideDiffContext.Provider>
        </div>

        <div className="flex h-[46px] shrink-0 items-center justify-between gap-3 border-t border-line bg-white pl-4 pr-40">
          <div className="flex items-center gap-3 text-[14px] text-ink-muted tabular-nums">
            <span className="rounded-[8px] border border-line bg-surface px-1.5 py-0.5 tabular-nums text-[14px] font-semibold text-ink">
              16:9 · 1920×1080
            </span>
            <span>
              슬라이드 {currentIdx + 1} / {sortedSlides.length}
            </span>
            <span className="text-line">|</span>
            <span>
              확정 {approvedCount}/{sortedSlides.length}장
            </span>
            {unapprovedCount > 0 && (
              <>
                <span className="hidden text-line sm:inline">|</span>
                <span className="hidden text-emphasis sm:inline">
                  검토 필요 {unapprovedCount}
                </span>
              </>
            )}
            <span className="hidden text-line xl:inline">|</span>
            <span className="hidden text-[14px] text-ink-subtle xl:inline">
              ← / → 키로 장표 이동
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => {
                const prev = sortedSlides[currentIdx - 1];
                if (prev) onSelectSlide(prev.id);
              }}
              className="inline-flex h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink hover:bg-surface disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
              이전
            </button>

            <button
              type="button"
              onClick={() =>
                updateSlide(bundle.project.id, currentSlide.id, {
                  review_status:
                    currentSlide.review_status === "APPROVED"
                      ? "NEEDS_REVIEW"
                      : "APPROVED",
                })
              }
              className="hidden sm:inline-flex h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-line bg-white px-2.5 text-[14px] text-ink hover:bg-surface cursor-pointer"
            >
              {currentSlide.review_status === "APPROVED" ? "확정 해제" : "확정"}
            </button>

            <button
              type="button"
              onClick={handleApproveAndNext}
              className="inline-flex h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-ink px-3.5 text-[14px] text-white hover:bg-ink-muted cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              {currentIdx < sortedSlides.length - 1
                ? "확정하고 다음"
                : "확정하고 QC 출력"}
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      <RightInspector
        bundle={bundle}
        slide={currentSlide}
        activeTab={inspectorTab}
        onTabChange={setInspectorTab}
        focusedFactId={focusedFactId}
        onDiffApplied={handleMarkApplied}
      />
    </div>
  );
}
