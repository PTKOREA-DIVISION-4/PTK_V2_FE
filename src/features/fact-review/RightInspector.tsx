"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  RotateCcw,
  Wand2,
} from "lucide-react";
import { AsyncActionButton } from "@/components/ui/AsyncActionButton";
import {
  InlineMarkdown,
  stripMarkdownInline,
} from "@/components/ui/MarkdownContent";
import { channelDisplayName } from "@/components/ui/ChannelBadge";
import { SourceViewerDrawer } from "@/components/ui/SourceViewerDrawer";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { computeSlideDiff } from "@/features/fact-review/slideDiff";
import {
  dataTypeLabel,
  elementLabel,
  sourcesCitedByBullets,
} from "@/lib/evidenceMap";
import { useFactbookStore } from "@/lib/store";
import {
  SECTION_LABELS,
  type ProjectBundle,
  type SlideDraft,
  type SourceItemDetail,
} from "@/lib/types";

// 슬라이드 텍스트는 캔버스에서 바로 고친다 (편집 ON). 패널은 근거 확인과 AI 수정만 담당한다.
export type InspectorTab = "EVIDENCE" | "AI";

const PRESET_PROMPTS = [
  "헤드카피를 수치 중심의 전략 보고서 톤으로 다듬어 줘",
  "경쟁사 대비 차별화 포인트를 불릿 첫 줄에 강조해 줘",
  "소비자 아쉬움 요인과 실행 제안 연결을 강화해 줘",
];

export function RightInspector({
  bundle,
  slide,
  activeTab,
  onTabChange,
  focusedFactId,
  onDiffApplied,
}: {
  bundle: ProjectBundle;
  slide: SlideDraft;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  focusedFactId: string | null;
  onDiffApplied?: (changedSlotKeys: Set<string>) => void;
}) {
  const {
    loadSourceDetail,
    bulkUpdateSourceStatus,
    previewCommentDiff,
    decideCommentDiff,
  } = useFactbookStore();
  const { pushToast } = useToast();

  const [commentText, setCommentText] = useState("");
  const [inspectSource, setInspectSource] = useState<SourceItemDetail | null>(null);
  const rawDiff = bundle.active_comment_diffs[slide.id];
  const activeDiff = rawDiff?.status === "PREVIEW_READY" ? rawDiff : undefined;
  const computedDiff = useMemo(
    () => (activeDiff ? computeSlideDiff(activeDiff) : null),
    [activeDiff]
  );

  const liveInspectSource = useMemo(
    () =>
      inspectSource
        ? bundle.sources.find((s) => s.id === inspectSource.id) ?? inspectSource
        : null,
    [inspectSource, bundle.sources]
  );

  const openEvidenceDrawer = (src: SourceItemDetail) => {
    setInspectSource(src);
    if (!src.content) {
      void loadSourceDetail(bundle.project.id, src.id).catch(() => {
        pushToast({
          tone: "warning",
          title: "원문 상세 내용을 불러오지 못했습니다.",
        });
      });
    }
  };

  useEffect(() => {
    setCommentText("");
  }, [slide.id]);

  const [expandedLists, setExpandedLists] = useState<Set<string>>(new Set());

  useEffect(() => {
    setExpandedLists(new Set());
  }, [slide.id]);

  const sourcesById = useMemo(
    () => new Map(bundle.sources.map((s) => [s.id, s])),
    [bundle.sources]
  );

  // 요소별 근거: BE evidence_map 의 원문 id 를 수집 원문 목록에서 찾는다
  const evidenceGroups = useMemo(
    () =>
      (slide.evidence_map ?? []).map((group) => {
        const pick = (ids: string[]) => {
          const found = ids
            .map((id) => sourcesById.get(id))
            .filter((s): s is SourceItemDetail => Boolean(s));
          return { found, missing: ids.length - found.length };
        };
        return {
          group,
          direct: pick(group.source_ids),
          reference: pick(group.reference_source_ids),
        };
      }),
    [slide.evidence_map, sourcesById]
  );

  // 근거 지도가 없는 이전 장표: 불릿 출처 URL 로 매칭하고, 없으면 같은 목차 원문을 보여준다
  const fallback = useMemo(() => {
    if (evidenceGroups.length > 0) return null;
    const cited = sourcesCitedByBullets(slide, bundle.sources);
    if (cited.length > 0) return { cited: true, sources: cited };
    return {
      cited: false,
      sources: bundle.sources.filter((s) => s.section_code === slide.section_code),
    };
  }, [evidenceGroups.length, slide, bundle.sources]);

  const evidenceCount = useMemo(() => {
    if (fallback) return fallback.sources.length;
    const ids = new Set<string>();
    for (const g of evidenceGroups) {
      for (const s of [...g.direct.found, ...g.reference.found]) ids.add(s.id);
    }
    return ids.size;
  }, [evidenceGroups, fallback]);

  const toggleList = (key: string) => {
    setExpandedLists((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderSourceCard = (src: SourceItemDetail) => {
    const isFocused = focusedFactId === src.id;
    return (
      <div
        key={src.id}
        className={`py-3 ${
          isFocused ? "-mx-2 rounded-[8px] bg-surface px-2" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] text-ink-muted">
            {channelDisplayName(src.channel)}
          </span>
          <StatusBadge
            tone={
              src.review_status === "APPROVED"
                ? "teal"
                : src.review_status === "REJECTED"
                  ? "coral"
                  : "amber"
            }
          >
            {src.review_status === "APPROVED"
              ? "승인됨"
              : src.review_status === "REJECTED"
                ? "제외됨"
                : "검토 대기"}
          </StatusBadge>
        </div>

        <h5 className="mt-1 text-[14px] font-semibold text-ink">
          {src.title}
        </h5>

        {src.thumbnail_url && (
          <button
            type="button"
            onClick={() => openEvidenceDrawer(src)}
            className="mt-2 block w-full overflow-hidden rounded-[8px] border border-line bg-surface cursor-pointer"
          >
            <img
              src={src.thumbnail_url}
              alt={src.title}
              className="h-28 w-full object-cover"
            />
          </button>
        )}

        {src.evidence_quote && (
          <blockquote className="mt-1.5 rounded-[8px] bg-surface px-2.5 py-1.5 text-[14px] leading-relaxed text-ink">
            “<InlineMarkdown text={src.evidence_quote} />”
          </blockquote>
        )}

        {src.content && (
          <p className="mt-1.5 line-clamp-3 text-[14px] leading-relaxed text-ink-muted">
            {stripMarkdownInline(src.content)}
          </p>
        )}

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => openEvidenceDrawer(src)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-white px-2 py-0.5 text-[14px] text-ink hover:bg-surface cursor-pointer"
            >
              <FileText className="h-3 w-3" />
              원문 보기
            </button>
            {src.source_url ? (
              <a
                href={src.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[14px] text-ink-muted hover:text-ink hover:underline"
              >
                원문 링크
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <span className="text-[14px] text-ink-subtle">
                {src.published_at ?? ""}
              </span>
            )}
          </div>

          {src.review_status !== "APPROVED" && (
            <button
              type="button"
              onClick={() => {
                bulkUpdateSourceStatus(bundle.project.id, {
                  sourceIds: [src.id],
                  reviewStatus: "APPROVED",
                });
                pushToast({
                  tone: "success",
                  title: "근거 자료가 승인되었습니다.",
                });
              }}
              className="inline-flex items-center gap-1 rounded-[8px] bg-ink px-2 py-1 text-[14px] text-white hover:bg-ink-muted cursor-pointer"
            >
              <Check className="h-3 w-3" />
              근거 승인
            </button>
          )}
        </div>
      </div>
    );
  };

  const PREVIEW_COUNT = 3;

  const renderSourceList = (
    key: string,
    title: string,
    list: { found: SourceItemDetail[]; missing: number },
    collapsedByDefault: boolean
  ) => {
    const total = list.found.length + list.missing;
    if (total === 0) return null;
    const expanded = expandedLists.has(key);
    const visible = collapsedByDefault
      ? expanded
        ? list.found
        : []
      : expanded
        ? list.found
        : list.found.slice(0, PREVIEW_COUNT);
    const hidden = list.found.length - visible.length;
    const canToggle = collapsedByDefault
      ? list.found.length > 0
      : list.found.length > PREVIEW_COUNT;
    return (
      <div className="mt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] text-ink-muted">
            {title} <span className="tabular-nums">{total}건</span>
          </span>
          {canToggle && (
            <button
              type="button"
              onClick={() => toggleList(key)}
              className="inline-flex items-center gap-0.5 text-[14px] text-ink-muted hover:text-ink cursor-pointer"
            >
              {expanded ? "접기" : collapsedByDefault ? "보기" : `${hidden}건 더 보기`}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
        {visible.length > 0 && (
          <div className="divide-y divide-line">{visible.map(renderSourceCard)}</div>
        )}
        {list.missing > 0 && (expanded || !collapsedByDefault) && (
          <p className="mt-1 text-[14px] text-ink-subtle">
            수집 목록에서 불러오지 않은 원문 {list.missing}건은 [수집 풀]에서 볼 수 있습니다.
          </p>
        )}
      </div>
    );
  };

  const handlePreviewAi = async () => {
    if (!commentText.trim()) {
      pushToast({
        tone: "warning",
        title: "수정 코멘트를 입력해 주세요.",
      });
      return;
    }
    await previewCommentDiff(bundle.project.id, slide.id, commentText.trim());
    pushToast({
      tone: "info",
      title: "AI 수정 Diff 초안이 생성되었습니다.",
      description: "변경 전/후를 비교한 뒤 [반영 확정] 또는 [원복]을 선택하세요.",
    });
  };

  const handleApplyDiff = () => {
    if (!activeDiff) return;
    const changed = computedDiff?.changedSlotKeys ?? new Set<string>();
    const count = computedDiff?.entries.length ?? 0;
    decideCommentDiff(bundle.project.id, slide.id, activeDiff.comment_id, "APPLY");
    setCommentText("");
    onDiffApplied?.(changed);
    pushToast({
      tone: "success",
      title: `AI 수정안이 반영되었습니다 (${count}개 항목 변경)`,
      description: "슬라이드에서 방금 변경된 영역을 강조 표시했습니다.",
    });
  };

  const handleRevertDiff = () => {
    if (!activeDiff) return;
    decideCommentDiff(bundle.project.id, slide.id, activeDiff.comment_id, "REVERT");
    pushToast({
      tone: "info",
      title: "AI 수정 제안을 취소하고 원본을 유지했습니다.",
    });
  };

  return (
    <aside className="flex h-full flex-col border-l border-line bg-white min-h-0">
      <div className="grid h-[44px] shrink-0 grid-cols-2 border-b border-line bg-white">
        <button
          type="button"
          onClick={() => onTabChange("EVIDENCE")}
          className={`flex items-center justify-center gap-1 border-b text-[14px] transition-colors cursor-pointer ${
            activeTab === "EVIDENCE"
              ? "border-ink font-semibold text-ink"
              : "border-transparent text-ink-subtle hover:text-ink"
          }`}
        >
          <span>근거</span>
          <span className="text-[14px] tabular-nums text-ink-subtle">
            {evidenceCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("AI")}
          className={`flex items-center justify-center gap-1.5 border-b text-[14px] transition-colors cursor-pointer ${
            activeTab === "AI"
              ? "border-ink font-semibold text-ink"
              : "border-transparent text-ink-subtle hover:text-ink"
          }`}
        >
          <span>AI</span>
          {activeDiff && (
            <span className="h-1.5 w-1.5 rounded-full bg-emphasis" />
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {activeTab === "EVIDENCE" && (
          <div>
            {evidenceGroups.length > 0 ? (
              <>
                <p className="mb-1 text-[14px] leading-relaxed text-ink-subtle">
                  장표 요소별로 쓰인 자료입니다. 정량은 게시글 건수를 센 결과, 정성은 원문 인용이나 AI 요약입니다.
                </p>
                <div className="divide-y divide-line">
                  {evidenceGroups.map(({ group, direct, reference }, idx) => (
                    <section key={`${group.element}-${idx}`} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[14px] font-semibold text-ink">
                          {elementLabel(group.element)}
                          <span className="ml-1.5 font-normal text-ink-muted">
                            {group.label}
                          </span>
                        </h4>
                        <StatusBadge tone={group.data_type === "QUANT" ? "obsidian" : "slate"}>
                          {dataTypeLabel(group)}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-[14px] leading-relaxed text-ink-muted">
                        {group.method}
                      </p>
                      {renderSourceList(`${idx}-direct`, "직접 사용", direct, false)}
                      {renderSourceList(
                        `${idx}-reference`,
                        "AI 참고",
                        reference,
                        direct.found.length + direct.missing > 0
                      )}
                    </section>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="mb-3 text-[14px] leading-relaxed text-ink-subtle">
                  {fallback?.cited
                    ? "핵심 발견에 출처로 연결된 자료입니다."
                    : `${SECTION_LABELS[slide.section_code]} 목차에서 수집한 자료입니다. 이 장표는 요소별 근거 정보가 없어, 장표를 다시 생성하면 차트와 표에 쓰인 자료를 나눠 볼 수 있습니다.`}
                </p>
                {!fallback || fallback.sources.length === 0 ? (
                  <p className="py-8 text-center text-[14px] text-ink-subtle">
                    연결된 텍스트 원문이 없습니다.
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {fallback.sources.map(renderSourceCard)}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "AI" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-[14px] text-ink">
                AI 수정 코멘트
              </label>
              <textarea
                rows={3}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="예: 경쟁사 대비 검색 점유율 격차를 헤드카피에 부각하고 전략 제안서 톤으로 정리해 줘."
                className="w-full rounded-[8px] border border-line bg-white p-2.5 text-[14px] leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />

              <div className="flex flex-col gap-1">
                {PRESET_PROMPTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCommentText(preset)}
                    className="rounded-[8px] border border-line bg-surface px-2.5 py-1.5 text-left text-[14px] text-ink-muted hover:border-line hover:text-ink cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <AsyncActionButton
                variant="primary"
                size="sm"
                loadingText="AI 수정 Diff 생성 중..."
                onAction={handlePreviewAi}
                className="w-full"
              >
                <Wand2 className="h-3.5 w-3.5" />
                AI 수정안 미리보기
              </AsyncActionButton>
            </div>

            {activeDiff && computedDiff && (
              <div className="space-y-3 rounded-[8px] border border-line bg-surface p-3">
                <div className="flex items-center justify-between">
                  <StatusBadge tone="obsidian">미리보기 대기</StatusBadge>
                  <span className="text-[12px] font-medium text-ink-muted tabular-nums">
                    변경 {computedDiff.entries.length}곳
                  </span>
                </div>

                <div className="rounded-[8px] border border-line bg-white px-2.5 py-2 text-[13px] text-ink-muted">
                  <span className="font-semibold text-ink">요청: </span>
                  {activeDiff.refined_comment}
                </div>

                {computedDiff.entries.length === 0 ? (
                  <div className="rounded-[8px] border border-line bg-white px-2.5 py-2 text-[13px] text-ink-muted">
                    변경된 내용이 없습니다.
                  </div>
                ) : (
                  <div className="max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
                    {computedDiff.entries.map((entry) => (
                      <div
                        key={entry.slotKey}
                        className="space-y-1.5 rounded-[8px] border border-line bg-white p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-ink-muted">
                            {entry.label}
                          </span>
                          <span className="rounded bg-surface px-1.5 py-0.5 text-[12px] font-medium text-ink-muted">
                            {entry.kind === "added"
                              ? "추가"
                              : entry.kind === "removed"
                                ? "삭제"
                                : "수정"}
                          </span>
                        </div>
                        {entry.beforeText && (
                          <div className="rounded-[6px] bg-surface px-2.5 py-1.5 text-[12px] leading-relaxed text-ink-subtle line-through break-keep">
                            {entry.beforeText}
                          </div>
                        )}
                        {entry.afterText && (
                          <div className="rounded-[6px] border border-emphasis-line bg-emphasis-soft/50 px-2.5 py-1.5 text-[13px] font-medium leading-relaxed text-ink break-keep">
                            {entry.afterText}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRevertDiff}
                    className="inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-[8px] border border-line bg-white text-[14px] text-ink hover:bg-surface cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    원복
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyDiff}
                    className="inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-[8px] bg-ink text-[14px] text-white hover:bg-ink-muted cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    확정
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <SourceViewerDrawer
        source={liveInspectSource}
        onClose={() => setInspectSource(null)}
      />
    </aside>
  );
}
