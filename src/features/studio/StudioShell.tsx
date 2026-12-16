"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LayoutGrid, MessageSquarePlus } from "lucide-react";
import { ApiCostChip } from "@/features/studio/ApiCostChip";
import { DataCollectionView } from "@/features/data-collection/DataCollectionView";
import { FactReviewStudio } from "@/features/fact-review/FactReviewStudio";
import { OverviewGrid } from "@/features/fact-review/OverviewGrid";
import { PptExportView } from "@/features/ppt-export/PptExportView";
import { ProjectBriefModal } from "@/features/project-setup/ProjectBriefModal";
import { FeedbackDrawer } from "@/features/qa-feedback/FeedbackDrawer";
import { useFactbookStore } from "@/lib/store";

export type StudioMode = "COLLECT" | "REVIEW" | "OVERVIEW" | "EXPORT";

export function StudioShell({ projectId }: { projectId: string }) {
  const {
    getBundle,
    getWorkflowMeta,
    syncState,
    ensureProjectLoaded,
    loadingList,
    loadingProjectId,
  } = useFactbookStore();
  const bundle = getBundle(projectId);

  const [mode, setMode] = useState<StudioMode>(() =>
    bundle && (bundle.last_job.status === "RUNNING" || bundle.slides.length === 0)
      ? "COLLECT"
      : "REVIEW"
  );
  const [selectedSlideId, setSelectedSlideId] = useState<string>(
    () => bundle?.slides[0]?.id ?? ""
  );
  const [briefOpen, setBriefOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const initialModeSetRef = useRef(false);

  // 첫 화면 결정은 프로젝트가 바뀔 때만 다시 한다. ensureProjectLoaded 는 수집 폴링마다
  // 새로 만들어지므로 같은 effect 에 두면 장표를 넘길 때 수집 화면으로 튕긴다(#69).
  useEffect(() => {
    initialModeSetRef.current = false;
  }, [projectId]);

  useEffect(() => {
    void ensureProjectLoaded(projectId);
  }, [ensureProjectLoaded, projectId]);

  useEffect(() => {
    if (!bundle?.loaded) return;
    if (!initialModeSetRef.current) {
      initialModeSetRef.current = true;
      const genActive =
        bundle.slide_gen_job?.status === "RUNNING" ||
        bundle.slide_gen_job?.status === "PENDING";
      if (genActive) {
        setMode("REVIEW");
      } else if (bundle.last_job.status === "RUNNING" || bundle.slides.length === 0) {
        setMode("COLLECT");
      }
    }
    if (!selectedSlideId && bundle.slides[0]?.id) {
      setSelectedSlideId(bundle.slides[0].id);
    }
  }, [bundle?.loaded, bundle?.last_job.status, bundle?.slide_gen_job?.status, bundle?.slides, selectedSlideId]);

  const workflowMeta = useMemo(
    () => (bundle ? getWorkflowMeta(bundle) : null),
    [bundle, getWorkflowMeta]
  );

  const selectedSlide = useMemo(
    () => bundle?.slides.find((s) => s.id === selectedSlideId),
    [bundle?.slides, selectedSlideId]
  );

  if (loadingList || loadingProjectId === projectId || (bundle && !bundle.loaded)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-5 text-center">
        <div className="h-6 w-6 animate-spin rounded-full border border-line border-t-ink" />
        <p className="mt-3 text-[14px] text-ink-muted">
          팩트북 워크스페이스 데이터를 불러오는 중입니다...
        </p>
      </div>
    );
  }

  if (!bundle || !workflowMeta) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-5 text-center">
        <h1 className="text-[16px] font-semibold text-ink">
          프로젝트를 찾을 수 없습니다
        </h1>
        <p className="mt-1.5 text-[14px] text-ink-muted">
          삭제되었거나 존재하지 않는 팩트북 ID ({projectId}) 입니다.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-ink px-4 text-[14px] text-white hover:bg-ink-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          문서 목록으로 돌아가기
        </Link>
      </div>
    );
  }

  const isCollecting =
    bundle.last_job.status === "RUNNING" ||
    (bundle.last_job.status === "PENDING" && !bundle.last_job.id.startsWith("idle-"));
  const isGeneratingSlides =
    bundle.slide_gen_job?.status === "RUNNING" ||
    bundle.slide_gen_job?.status === "PENDING";

  const handleOpenSlideFromOtherMode = (slideId: string) => {
    setSelectedSlideId(slideId);
    setMode("REVIEW");
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      {/* Light-Mode Black-Main + Orange-Point 2-Tier Header */}
      <header className="sticky top-0 z-30 bg-white">

        {/* TIER 1: Crisp White Title Bar (40px) */}
        <div className="flex h-[48px] items-center justify-between border-b border-line bg-white px-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-ink hover:opacity-80 transition-opacity"
              title="문서 목록으로"
            >
              <span className="text-[14px] font-semibold">
                Division 4
              </span>
            </Link>

            <Link
              href="/"
              className="inline-flex h-6 w-6 items-center justify-center rounded-[8px] text-ink-muted hover:bg-surface hover:text-ink"
              aria-label="문서 목록으로 돌아가기"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>

            <span className="hidden text-[14px] text-ink-subtle sm:inline">
              {syncState === "saving" ? "저장 중..." : "저장됨"}
            </span>
          </div>

          <div className="min-w-0 px-4 text-center">
            <p className="truncate text-[14px] font-semibold text-ink">
              {bundle.project.name}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-2 text-[14px] text-ink-subtle md:flex">
              <span>{bundle.project.brand_name}</span>
              <span>·</span>
              <span className="tabular-nums">
                {bundle.project.period_start} ~ {bundle.project.period_end}
              </span>
            </div>
            <ApiCostChip
              projectId={projectId}
              refreshKey={`${bundle.last_job.id}:${bundle.last_job.status}:${bundle.slide_gen_job?.id ?? ""}:${bundle.slide_gen_job?.status ?? ""}`}
            />
          </div>
        </div>

        {/* TIER 2: Menu & Action Bar (42px) */}
        <div className="flex h-[52px] items-center justify-between gap-3 border-b border-line bg-surface px-3.5">
          <nav className="flex h-full items-center gap-1 overflow-x-auto">
            {(
              [
                {
                  key: "COLLECT",
                  label: `자료·수집 풀 (${workflowMeta.total_sources_count})`,
                },
                {
                  key: "REVIEW",
                  label: `장표 스튜디오 (${workflowMeta.approved_slides_count}/${workflowMeta.total_slides_count})`,
                },
                {
                  key: "OVERVIEW",
                  label: "전체 모아보기",
                },
                {
                  key: "EXPORT",
                  label: "사전 QC · 출력",
                },
              ] as const
            ).map((tab) => {
              const active = mode === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMode(tab.key)}
                  className={`flex h-full shrink-0 items-center gap-1.5 border-b px-3 text-[14px] transition-colors cursor-pointer ${
                    active
                      ? "border-ink font-semibold text-ink"
                      : "border-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.key === "COLLECT" && isCollecting && (
                    <span className="inline-flex items-center gap-1 rounded-[8px] border border-emphasis-line bg-emphasis-soft px-1.5 py-0.5 text-[12px] font-semibold text-emphasis tabular-nums">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emphasis" />
                      수집 중 {bundle.last_job.progress_pct}%
                    </span>
                  )}
                  {tab.key === "REVIEW" && isGeneratingSlides && (
                    <span className="inline-flex items-center gap-1 rounded-[8px] border border-emphasis-line bg-emphasis-soft px-1.5 py-0.5 text-[12px] font-semibold text-emphasis tabular-nums">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emphasis" />
                      생성 중 {bundle.slide_gen_job?.progress_pct ?? 0}%
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBriefOpen(true)}
              className="inline-flex h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-line bg-white px-2.5 text-[14px] text-ink hover:bg-surface cursor-pointer"
            >
              요청·자료
            </button>
            <button
              type="button"
              onClick={() => setMode("OVERVIEW")}
              className="hidden sm:inline-flex h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-line bg-white px-2.5 text-[14px] text-ink hover:bg-surface cursor-pointer"
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
              모아보기
            </button>
            <button
              type="button"
              onClick={() => setMode("EXPORT")}
              className="inline-flex h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-ink px-3 text-[14px] text-white hover:bg-ink-muted cursor-pointer"
            >
              PPTX로 내보내기
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        {mode === "COLLECT" && (
          <DataCollectionView
            bundle={bundle}
            onGoToStudio={() => setMode("REVIEW")}
          />
        )}
        {mode === "REVIEW" && (
          <FactReviewStudio
            bundle={bundle}
            selectedSlideId={selectedSlideId}
            onSelectSlide={setSelectedSlideId}
            onGoToExport={() => setMode("EXPORT")}
            onGoToCollection={() => setMode("COLLECT")}
          />
        )}
        {mode === "OVERVIEW" && (
          <OverviewGrid
            bundle={bundle}
            onOpenSlide={handleOpenSlideFromOtherMode}
          />
        )}
        {mode === "EXPORT" && (
          <PptExportView
            bundle={bundle}
            onJumpToSlide={handleOpenSlideFromOtherMode}
            onGoToCollection={() => setMode("COLLECT")}
          />
        )}
      </main>

      <ProjectBriefModal
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        bundle={bundle}
      />

      {!feedbackOpen && (
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          aria-label="피드백 작성"
          className={`fixed right-5 z-40 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[14px] font-medium text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-ink-muted cursor-pointer ${
            mode === "REVIEW" ? "bottom-14" : "bottom-5"
          }`}
        >
          <MessageSquarePlus className="h-4 w-4 shrink-0" />
          <span>피드백 작성</span>
        </button>
      )}

      <FeedbackDrawer
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        bundle={bundle}
        stage={mode}
        selectedSlide={selectedSlide}
      />
    </div>
  );
}
