"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  Facebook,
  Filter,
  Heart,
  Info,
  Instagram,
  MessageCircle,
  RefreshCw,
  Music2,
  Search,
  Share2,
  TrendingUp,
  Twitter,
  Video,
  X,
  Youtube,
} from "lucide-react";
import {
  DataLabSosBarChart,
  DataLabTrendChart,
} from "@/components/visuals/FactbookCharts";
import { AsyncActionButton } from "@/components/ui/AsyncActionButton";
import { ChannelBadge, ChannelGlyph, normalizeChannelKey } from "@/components/ui/ChannelBadge";
import { stripMarkdownInline } from "@/components/ui/MarkdownContent";
import { SourceViewerDrawer } from "@/components/ui/SourceViewerDrawer";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { useToast } from "@/components/ui/ToastProvider";
import {
  CollectionProgressPanel,
  DataLabSkeleton,
  SnsTop5Skeleton,
  SourcesRefreshingBanner,
  SourcesTableSkeleton,
  effectiveSubtaskStatus,
} from "@/features/data-collection/CollectionLoadingState";
import { AwardCasesPanel } from "@/features/data-collection/AwardCasePanels";
import { CreativeScoreRow, CreativeSummaryPanel } from "@/features/data-collection/CreativePanels";
import { buildSourceUsageIndex, formatSourceUsage } from "@/lib/evidenceMap";
import { useFactbookStore } from "@/lib/store";
import {
  SECTION_LABELS,
  type ProjectBundle,
  type ReviewStatus,
  type SectionCode,
  type SnsTopPost,
  type SourceItemDetail,
} from "@/lib/types";

type PoolSubTab = "SOURCES" | "DATALAB" | "SNS_TOP5" | "AWARD_CASES";

function getPlatformBadgeMeta(platform: string) {
  const key = platform.toUpperCase();
  if (key === "YOUTUBE") {
    return {
      label: "YouTube",
      Icon: Youtube,
      pillClass: "border-line bg-surface text-negative",
      iconClass: "text-negative",
    };
  }
  if (key === "INSTAGRAM") {
    return {
      label: "Instagram",
      Icon: Instagram,
      pillClass: "border-line bg-surface text-ink",
      iconClass: "text-ink-muted",
    };
  }
  const global = {
    TIKTOK: { label: "TikTok", Icon: Music2 },
    X: { label: "X", Icon: Twitter },
    FACEBOOK: { label: "Facebook", Icon: Facebook },
  }[key as "TIKTOK" | "X" | "FACEBOOK"];
  if (global) {
    return {
      ...global,
      pillClass: "border-line bg-surface text-ink",
      iconClass: "text-ink-muted",
    };
  }
  return {
    label: platform,
    Icon: Video,
    pillClass: "border-line bg-surface text-ink",
    iconClass: "text-ink-muted",
  };
}

/** 키워드 발굴 게시물의 작성자 — BE 가 key_takeaway 에 "@작성자 | '검색어' 검색" 으로 넣어 준다 */
function keywordAuthorOf(post: SnsTopPost): string {
  const head = (post.key_takeaway || "").split(" | ")[0]?.trim() ?? "";
  return head.startsWith("@") ? head : "";
}

function getReviewBadgeProps(status: ReviewStatus) {
  if (status === "APPROVED") {
    return { tone: "teal" as const, label: "승인됨" };
  }
  if (status === "REJECTED") {
    return { tone: "coral" as const, label: "제외됨" };
  }
  return { tone: "amber" as const, label: "검토 대기" };
}

function getSentimentBadge(sentiment: SourceItemDetail["sentiment"]) {
  if (sentiment === "POSITIVE") return { tone: "teal" as const, label: "긍정" };
  if (sentiment === "NEGATIVE") return { tone: "coral" as const, label: "부정" };
  if (sentiment === "MIXED") return { tone: "amber" as const, label: "복합" };
  return { tone: "slate" as const, label: "중립" };
}

export function DataCollectionView({
  bundle,
  onGoToStudio,
}: {
  bundle: ProjectBundle;
  onGoToStudio: () => void;
}) {
  const {
    getSourceFacets,
    runCollectionSimulation,
    loadSourceDetail,
    bulkUpdateSourceStatus,
    generateSlides,
  } = useFactbookStore();
  const { pushToast } = useToast();

  const [subTab, setSubTab] = useState<PoolSubTab>("SOURCES");
  const [isTriggeringCollection, setIsTriggeringCollection] = useState(false);

  const isCollecting =
    isTriggeringCollection ||
    bundle.last_job.status === "RUNNING" ||
    (bundle.last_job.status === "PENDING" && !bundle.last_job.id.startsWith("idle-"));

  const [jobExpanded, setJobExpanded] = useState<boolean>(
    isCollecting || bundle.last_job.status !== "COMPLETED"
  );

  useEffect(() => {
    if (isCollecting) {
      setJobExpanded(true);
    }
  }, [isCollecting]);

  const [searchQuery, setSearchQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState<SectionCode | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "ALL">("ALL");
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeSource, setActiveSource] = useState<SourceItemDetail | null>(null);

  const [snsFilter, setSnsFilter] = useState<
    "ALL" | "OWN" | "COMPETITOR" | "COLLAB" | "KEYWORD"
  >("ALL");
  const [snsPlatformFilter, setSnsPlatformFilter] = useState<string>("ALL");
  const [datalabMetric, setDatalabMetric] = useState<
    "SEARCH_TREND" | "SHOPPING_INSIGHT"
  >("SEARCH_TREND");

  const facets = useMemo(() => getSourceFacets(bundle), [bundle, getSourceFacets]);

  // 원문 id → 어느 장표의 어느 요소에 쓰였는지 (장표 근거 지도 기준)
  const sourceUsage = useMemo(
    () => buildSourceUsageIndex(bundle.slides),
    [bundle.slides]
  );

  const filteredSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.sources.filter((src) => {
      if (sectionFilter !== "ALL" && src.section_code !== sectionFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && src.review_status !== statusFilter) {
        return false;
      }
      if (channelFilter !== "ALL" && src.channel !== channelFilter) {
        return false;
      }
      if (q) {
        const hay = `${src.title} ${src.content} ${src.evidence_quote ?? ""} ${src.channel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bundle.sources, searchQuery, sectionFilter, statusFilter, channelFilter]);

  const collabLabel = `${bundle.project.brand_name} 협업`;

  // 급성장 게시물: TOP 5 와 겹치면 그 카드에 배지만 달고, TOP 5 밖이면 카드로 따로 보여준다
  const breakoutByUrl = useMemo(() => {
    const map = new Map<string, SnsTopPost>();
    for (const p of bundle.sns_breakout_posts ?? []) {
      if (p.post_url) map.set(p.post_url, p);
    }
    return map;
  }, [bundle.sns_breakout_posts]);

  const snsCardPosts = useMemo(() => {
    const topUrls = new Set(bundle.sns_top_posts.map((p) => p.post_url));
    const outside = (bundle.sns_breakout_posts ?? []).filter((p) => !topUrls.has(p.post_url));
    // 키워드·해시태그 발굴 콘텐츠는 공식 계정 밖 게시물이라 별도 묶음으로 뒤에 붙인다
    return [...bundle.sns_top_posts, ...outside, ...(bundle.sns_keyword_posts ?? [])];
  }, [bundle.sns_top_posts, bundle.sns_breakout_posts, bundle.sns_keyword_posts]);

  const snsScopeCounts = useMemo(() => {
    const own = bundle.sns_top_posts.filter(
      (p) => p.owner_type === "OWN" && p.brand_label !== collabLabel
    ).length;
    const comp = bundle.sns_top_posts.filter(
      (p) => p.owner_type === "COMPETITOR" && p.brand_label !== collabLabel
    ).length;
    const collab = bundle.sns_top_posts.filter(
      (p) => p.is_creator_collab || p.brand_label === collabLabel
    ).length;
    const keywordPosts = bundle.sns_keyword_posts ?? [];
    const byPlatform: Record<string, number> = {};
    for (const p of [...bundle.sns_top_posts, ...keywordPosts]) {
      const k = p.platform.toUpperCase();
      byPlatform[k] = (byPlatform[k] ?? 0) + 1;
    }
    return {
      total: bundle.sns_top_posts.length + keywordPosts.length,
      own,
      comp,
      collab,
      keyword: keywordPosts.length,
      byPlatform,
    };
  }, [bundle.sns_top_posts, bundle.sns_keyword_posts, collabLabel]);

  const filteredSnsPosts = useMemo(() => {
    return snsCardPosts.filter((post) => {
      if (
        snsFilter === "OWN" &&
        !(post.owner_type === "OWN" && post.brand_label !== collabLabel)
      ) {
        return false;
      }
      if (
        snsFilter === "COMPETITOR" &&
        !(post.owner_type === "COMPETITOR" && post.brand_label !== collabLabel)
      ) {
        return false;
      }
      if (
        snsFilter === "COLLAB" &&
        !(post.is_creator_collab || post.brand_label === collabLabel)
      ) {
        return false;
      }
      if (snsFilter === "KEYWORD" && post.rank_kind !== "KEYWORD") {
        return false;
      }
      if (
        snsPlatformFilter !== "ALL" &&
        post.platform.toUpperCase() !== snsPlatformFilter
      ) {
        return false;
      }
      return true;
    });
  }, [snsCardPosts, collabLabel, snsFilter, snsPlatformFilter]);

  const groupedSnsByCompany = useMemo(() => {
    type PlatformLane = {
      platform: string;
      posts: SnsTopPost[];
    };
    type CompanyGroup = {
      key: string;
      brandLabel: string;
      role: "OWN" | "COMPETITOR" | "COLLAB" | "KEYWORD";
      roleLabel: string;
      totalCount: number;
      platforms: PlatformLane[];
    };

    const companyMap = new Map<string, {
      brandLabel: string;
      role: "OWN" | "COMPETITOR" | "COLLAB" | "KEYWORD";
      roleLabel: string;
      platformMap: Map<string, SnsTopPost[]>;
    }>();

    for (const post of filteredSnsPosts) {
      const isCollabBucket = post.brand_label === collabLabel;
      const role: "OWN" | "COMPETITOR" | "COLLAB" | "KEYWORD" =
        post.rank_kind === "KEYWORD"
          ? "KEYWORD"
          : isCollabBucket
            ? "COLLAB"
            : post.owner_type === "OWN"
              ? "OWN"
              : "COMPETITOR";
      const roleLabel =
        role === "OWN"
          ? "자사 공식"
          : role === "COMPETITOR"
            ? "경쟁사 공식"
            : role === "KEYWORD"
              ? "키워드·해시태그 발굴"
              : "크리에이터 협업";
      const key = `${role}:${post.brand_label}`;
      if (!companyMap.has(key)) {
        companyMap.set(key, {
          brandLabel: post.brand_label,
          role,
          roleLabel,
          platformMap: new Map(),
        });
      }
      const platKey = post.platform.toUpperCase();
      const bucket = companyMap.get(key)!;
      const arr = bucket.platformMap.get(platKey) ?? [];
      arr.push(post);
      bucket.platformMap.set(platKey, arr);
    }

    const roleOrder: Record<"OWN" | "COMPETITOR" | "COLLAB" | "KEYWORD", number> = {
      OWN: 0,
      COMPETITOR: 1,
      COLLAB: 2,
      KEYWORD: 3,
    };

    const result: CompanyGroup[] = [];
    for (const [key, val] of companyMap.entries()) {
      const platforms: PlatformLane[] = Array.from(val.platformMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([platform, posts]) => ({
          platform,
          // 누적 TOP 순위 다음에 TOP 5 밖 급성장 게시물
          posts: [...posts].sort(
            (a, b) =>
              Number(a.rank_kind === "BREAKOUT") - Number(b.rank_kind === "BREAKOUT") ||
              a.rank_order - b.rank_order
          ),
        }));
      result.push({
        key,
        brandLabel: val.brandLabel,
        role: val.role,
        roleLabel: val.roleLabel,
        totalCount: platforms.reduce((acc, p) => acc + p.posts.length, 0),
        platforms,
      });
    }
    return result.sort((a, b) => roleOrder[a.role] - roleOrder[b.role]);
  }, [collabLabel, filteredSnsPosts]);

  // 끝난 작업 안에 '진행 중'으로 남은 항목도 실패로 보고 재수집 대상에 넣는다
  const failedSubtasks = bundle.last_job.subtasks.filter(
    (st) =>
      effectiveSubtaskStatus(bundle.last_job.status, isCollecting, st.status) === "FAILED"
  );

  const allFilteredSelected =
    filteredSources.length > 0 &&
    filteredSources.every((s) => selectedIds.includes(s.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const visibleSet = new Set(filteredSources.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([
        ...selectedIds,
        ...filteredSources.map((s) => s.id),
      ]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openSourceDrawer = (src: SourceItemDetail) => {
    setActiveSource(src);
    if (!src.content) {
      void loadSourceDetail(bundle.project.id, src.id).catch(() => {
        pushToast({
          tone: "warning",
          title: "원문 상세 내용을 불러오지 못했습니다.",
        });
      });
    }
  };

  const handleBulkDecision = async (
    reviewStatus: ReviewStatus,
    allMatching = false
  ) => {
    const count = await bulkUpdateSourceStatus(bundle.project.id, {
      sourceIds: allMatching ? undefined : selectedIds,
      reviewStatus,
      filterSection: sectionFilter,
      filterChannel: channelFilter,
      filterAllMatching: allMatching,
    });
    if (!allMatching) {
      setSelectedIds([]);
    }
    pushToast({
      tone: reviewStatus === "APPROVED" ? "success" : "info",
      title: `${count}건의 자료를 '${reviewStatus === "APPROVED" ? "승인" : "제외"}' 처리했습니다.`,
      description: "승인된 자료만 장표 근거 및 요약 생성에 반영됩니다.",
    });
  };

  const handleRetryFailed = async () => {
    const keys = failedSubtasks.map((st) => st.subtask_key);
    setIsTriggeringCollection(true);
    try {
      await runCollectionSimulation(bundle.project.id, keys);
      pushToast({
        tone: "success",
        title: "실패 항목 재수집 완료",
        description: "신규 수집 원문과 분석 지표가 자료 풀에 반영되었습니다.",
      });
    } finally {
      setIsTriggeringCollection(false);
    }
  };

  const handleFullRecollect = async () => {
    setIsTriggeringCollection(true);
    try {
      await runCollectionSimulation(bundle.project.id);
      pushToast({
        tone: "success",
        title: "전체 수집 파이프라인 재실행 완료",
        description: "웹 리서치 · 네이버 데이터랩 · SNS TOP 5가 최신화되었습니다.",
      });
    } finally {
      setIsTriggeringCollection(false);
    }
  };

  const handleGenerateSlides = async () => {
    await generateSlides(bundle.project.id, bundle.project.summary_split_mode);
    pushToast({
      tone: "info",
      title: "실시간 장표 생성을 시작했습니다.",
      description: "스튜디오에서 표지·목차와 각 파트가 채워지는 과정을 바로 확인할 수 있습니다.",
    });
    onGoToStudio();
  };

  const liveActiveSource = useMemo(
    () =>
      activeSource
        ? bundle.sources.find((s) => s.id === activeSource.id) ?? activeSource
        : null,
    [activeSource, bundle.sources]
  );

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 px-6 py-5">
      {/* Live Collection Progress Monitor */}
      <CollectionProgressPanel
        job={bundle.last_job}
        facets={facets}
        isCollecting={isCollecting}
        expanded={jobExpanded}
        onToggleExpand={() => setJobExpanded((v) => !v)}
        actions={
          <>
            {failedSubtasks.length > 0 && (
              <AsyncActionButton
                variant="secondary"
                size="sm"
                loadingText="재수집 중..."
                disabled={isCollecting}
                onAction={handleRetryFailed}
                className="border-emphasis-line bg-emphasis-soft text-emphasis hover:bg-emphasis-soft"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                실패 {failedSubtasks.length}건 재시도
              </AsyncActionButton>
            )}
            <AsyncActionButton
              variant="secondary"
              size="sm"
              loadingText="전체 재수집 중..."
              disabled={isCollecting}
              onAction={handleFullRecollect}
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isCollecting ? "animate-spin" : ""}`} />
              {isCollecting ? "수집 실행 중" : "전체 재수집"}
            </AsyncActionButton>
            <AsyncActionButton
              variant="primary"
              size="sm"
              loadingText="장표 생성 중..."
              disabled={isCollecting}
              onAction={handleGenerateSlides}
              title={isCollecting ? "자료 수집이 끝난 뒤 장표를 생성할 수 있습니다." : undefined}
            >
              장표 초안 (재)생성
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </AsyncActionButton>
          </>
        }
      />

      {/* Sub-tab Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div className="flex items-center gap-1">
          {(
            [
              { key: "SOURCES", label: `수집 원문 인덱스 (${bundle.sources.length})` },
              { key: "DATALAB", label: `네이버 데이터랩 (${bundle.datalab.length})` },
              { key: "SNS_TOP5", label: `SNS 인기 게시물 TOP 5 (${bundle.sns_top_posts.length})` },
              { key: "AWARD_CASES", label: `광고제 수상작 Case Study (${bundle.award_cases?.length ?? 0})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={`border-b px-3 py-2.5 text-[14px] transition-colors cursor-pointer ${
                subTab === t.key
                  ? "border-ink font-semibold text-ink"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <p className="pb-2 text-[14px] text-ink-subtle">
          항목을 클릭하면 우측 드로어에서 원문을 대조할 수 있으며, 제외되지 않은 수집 자료는 장표 생성에 자동 반영됩니다.
        </p>
      </div>

      {/* TAB 1: COLLECTED SOURCES */}
      {subTab === "SOURCES" && (
        <div className="space-y-3">
          <div className="rounded-[8px] border border-line bg-white p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="제목, 본문 인용문, 채널명 검색..."
                  className="w-full h-9 rounded-[8px] border border-line bg-white pl-9 pr-3 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                  <StyledSelect
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
                    aria-label="채널 필터"
                    className="text-[14px]"
                  >
                    <option value="ALL">전체 채널</option>
                    {Object.entries(facets.by_channel).map(([ch, cnt]) => (
                      <option key={ch} value={ch}>
                        {ch} ({cnt})
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map(
                  (st) => {
                    const count =
                      st === "ALL"
                        ? facets.total
                        : facets.by_review_status[st] ?? 0;
                    const label =
                      st === "ALL"
                        ? "전체"
                        : st === "PENDING"
                          ? "검토 대기"
                          : st === "APPROVED"
                            ? "승인됨"
                            : "제외됨";
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`h-9 shrink-0 whitespace-nowrap rounded-[8px] px-2.5 text-[14px] transition-colors cursor-pointer ${
                          statusFilter === st
                            ? "bg-ink text-white"
                            : "border border-line bg-white text-ink-muted hover:bg-surface"
                        }`}
                      >
                        {label} <span className="tabular-nums">({count})</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
              <button
                type="button"
                onClick={() => setSectionFilter("ALL")}
                className={`rounded-[8px] px-2.5 py-1 text-[14px] transition-colors cursor-pointer ${
                  sectionFilter === "ALL"
                    ? "bg-ink text-white"
                    : "bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                전체 목차 ({facets.total})
              </button>
              {(Object.keys(SECTION_LABELS) as SectionCode[]).map((sec) => {
                const cnt = facets.by_section[sec] ?? 0;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSectionFilter(sec)}
                    className={`rounded-[8px] px-2.5 py-1 text-[14px] transition-colors cursor-pointer ${
                      sectionFilter === sec
                        ? "bg-ink text-white"
                        : "bg-surface text-ink-muted hover:text-ink"
                    }`}
                  >
                    {SECTION_LABELS[sec]} ({cnt})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bulk Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-line bg-white px-4 py-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-ink">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded-[8px] border-line accent-ink"
              />
              현재 목록 전체 선택 ({filteredSources.length}건 중{" "}
              <span className="font-semibold text-ink">
                {selectedIds.length}
              </span>
              건 선택됨)
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleBulkDecision("APPROVED", false)}
                    className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-ink px-3 text-[14px] text-white hover:bg-ink-muted cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    선택 {selectedIds.length}건 승인
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkDecision("REJECTED", false)}
                    className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-line bg-white px-3 text-[14px] text-negative hover:bg-surface cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    선택 제외
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleBulkDecision("APPROVED", true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink hover:bg-surface cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-ink" />
                  현재 필터 조건 전체 승인
                </button>
              )}
            </div>
          </div>

          {isCollecting && filteredSources.length > 0 && <SourcesRefreshingBanner />}

          {/* Desktop Sources Data Table */}
          {isCollecting && bundle.sources.length === 0 ? (
            <SourcesTableSkeleton />
          ) : (
          <div className="overflow-x-auto rounded-[8px] border border-line bg-white">
            {filteredSources.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <p className="text-[14px] text-ink-muted">
                  조건에 맞는 수집 자료가 없습니다.
                </p>
                <p className="mt-1 text-[14px] text-ink-subtle">
                  검색어나 목차/상태 필터를 초기화해 보세요.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-[14px]">
                <thead className="border-b border-line bg-surface text-[14px] font-semibold text-ink-muted">
                  <tr>
                    <th className="w-10 px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                        aria-label="전체 선택"
                        className="h-4 w-4 rounded-[8px] border-line accent-ink"
                      />
                    </th>
                    <th className="w-36 whitespace-nowrap px-3 py-3">목차</th>
                    <th className="w-36 whitespace-nowrap px-3 py-3">채널</th>
                    <th className="px-3 py-3">제목 · 핵심 인용문</th>
                    <th className="w-28 whitespace-nowrap px-3 py-3">감성 · 반응</th>
                    <th className="w-28 whitespace-nowrap px-3 py-3">상태</th>
                    <th className="w-28 whitespace-nowrap px-3 py-3">수집일</th>
                    <th className="w-36 whitespace-nowrap px-4 py-3 text-right">검수 액션</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredSources.map((src) => {
                    const rev = getReviewBadgeProps(src.review_status);
                    const sent = getSentimentBadge(src.sentiment);
                    const checked = selectedIds.includes(src.id);

                    return (
                      <tr
                        key={src.id}
                        className={`group transition-colors hover:bg-surface ${
                          checked ? "bg-surface" : "bg-white"
                        }`}
                      >
                        <td className="px-4 py-3 text-center align-top">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(src.id)}
                            aria-label={`${src.title} 선택`}
                            className="mt-0.5 h-4 w-4 rounded-[8px] border-line accent-ink"
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-top">
                          <StatusBadge tone="slate">
                            {SECTION_LABELS[src.section_code]}
                          </StatusBadge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-top">
                          <ChannelBadge channel={src.channel} compact />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <button
                            type="button"
                            onClick={() => openSourceDrawer(src)}
                            className="flex w-full items-start gap-3 text-left cursor-pointer"
                          >
                            {src.thumbnail_url && (
                              <div className="h-12 w-16 shrink-0 overflow-hidden rounded-[8px] border border-line bg-surface">
                                <img
                                  src={src.thumbnail_url}
                                  alt={src.title}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-semibold text-ink group-hover:underline">
                                {src.title}
                              </p>
                              {src.brand_excluded && (
                                <p
                                  className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-subtle"
                                  title="프로젝트 설정의 '분석에서 제외할 브랜드' 원문으로 판정돼 장표 생성에서 빠집니다"
                                >
                                  <StatusBadge tone="coral">분석 제외</StatusBadge>
                                  제외 브랜드 원문 · 장표에 쓰이지 않음
                                </p>
                              )}
                              {src.evidence_quote && (
                                <p className="mt-1 line-clamp-1 text-[14px] text-ink-muted">
                                  “{stripMarkdownInline(src.evidence_quote)}”
                                </p>
                              )}
                              {sourceUsage.has(src.id) && (
                                <p className="mt-1 text-[14px] text-ink-subtle">
                                  <span className="text-ink-muted">활용 장표</span>{" "}
                                  {formatSourceUsage(sourceUsage.get(src.id) ?? [])}
                                </p>
                              )}
                            </div>
                          </button>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge tone={sent.tone}>{sent.label}</StatusBadge>
                          {src.voc_keyword && (
                            <p
                              className="mt-1 break-keep text-[13px] leading-snug text-ink-muted"
                              title="AI 가 판정한 반응 키워드 (소비자 분석 4-3 키워드 순위에 집계)"
                            >
                              {src.voc_keyword}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge tone={rev.tone} dot>
                            {rev.label}
                          </StatusBadge>
                        </td>
                        <td className="px-3 py-3 align-top tabular-nums whitespace-nowrap text-ink-subtle">
                          {src.published_at ? src.published_at.slice(0, 10) : "-"}
                        </td>
                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {src.review_status !== "APPROVED" && (
                              <button
                                type="button"
                                onClick={() =>
                                  bulkUpdateSourceStatus(bundle.project.id, {
                                    sourceIds: [src.id],
                                    reviewStatus: "APPROVED",
                                  })
                                }
                                className="h-7 shrink-0 whitespace-nowrap rounded-[8px] border border-line bg-surface px-2 text-[14px] text-ink hover:bg-line cursor-pointer"
                              >
                                승인
                              </button>
                            )}
                            {src.review_status !== "REJECTED" && (
                              <button
                                type="button"
                                onClick={() =>
                                  bulkUpdateSourceStatus(bundle.project.id, {
                                    sourceIds: [src.id],
                                    reviewStatus: "REJECTED",
                                  })
                                }
                                className="h-7 shrink-0 whitespace-nowrap rounded-[8px] border border-line bg-white px-2 text-[14px] text-ink-muted hover:bg-surface cursor-pointer"
                              >
                                제외
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openSourceDrawer(src)}
                              className="h-7 shrink-0 whitespace-nowrap rounded-[8px] px-2 text-[14px] text-ink hover:bg-surface cursor-pointer"
                            >
                              원문
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          )}
        </div>
      )}

      {/* TAB 2: NAVER DATALAB */}
      {subTab === "DATALAB" && (
        isCollecting && bundle.datalab.length === 0 ? (
          <DataLabSkeleton />
        ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-line bg-surface px-4 py-3 text-[14px] text-ink">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
              <div>
                <p className="font-semibold">
                  산출 근거 투명 공개 원칙 (임의 점수화 없음)
                </p>
                <p className="mt-0.5 text-ink-muted">
                  {bundle.datalab.find((s) => s.metric_type === datalabMetric)?.methodology_note ??
                    bundle.datalab[0]?.methodology_note ??
                    "출처: 네이버 데이터랩 통합검색어 트렌드 | 기준: 비교군 최댓값=100 상대지수 및 구간 합산 점유율(%)"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-[8px] border border-line bg-white p-1">
              {(
                [
                  { key: "SEARCH_TREND", label: "통합검색 트렌드" },
                  { key: "SHOPPING_INSIGHT", label: "쇼핑 인사이트 클릭" },
                ] as const
              ).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setDatalabMetric(m.key)}
                  className={`h-7 rounded-[8px] px-2.5 text-[14px] transition-colors cursor-pointer ${
                    datalabMetric === m.key
                      ? "bg-ink text-white"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-[8px] border border-line bg-white p-5">
              <h3 className="text-[16px] font-semibold text-ink">
                {datalabMetric === "SHOPPING_INSIGHT"
                  ? "주차별 쇼핑 클릭 추이 (최댓값=100 상대지수)"
                  : "주차별 검색량 추이 (최댓값=100 상대지수)"}
              </h3>
              <p className="mt-0.5 text-[14px] text-ink-subtle">
                {bundle.project.period_start} ~ {bundle.project.period_end}
              </p>
              <div className="mt-4">
                <DataLabTrendChart seriesList={bundle.datalab} metricType={datalabMetric} />
              </div>
            </div>

            <div className="rounded-[8px] border border-line bg-white p-5">
              <h3 className="text-[16px] font-semibold text-ink">
                {datalabMetric === "SHOPPING_INSIGHT"
                  ? "구간 쇼핑 관심 점유율 비교 (%)"
                  : "구간 검색 점유율 비교 (Share of Search %)"}
              </h3>
              <p className="mt-0.5 text-[14px] text-ink-subtle">
                비교 그룹의 구간 상대지수 합산 대비 비중
              </p>
              <div className="mt-4">
                <DataLabSosBarChart seriesList={bundle.datalab} metricType={datalabMetric} />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[8px] border border-line bg-white">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-line bg-surface text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">유형</th>
                  <th className="px-4 py-3 font-semibold">구분</th>
                  <th className="px-4 py-3 font-semibold">키워드 그룹</th>
                  <th className="px-4 py-3 font-semibold text-right">
                    구간 합산 지수
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    구간 점유율 (%)
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    기간 증감률
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    최고점 (Peak)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {bundle.datalab.map((row) => (
                  <tr key={row.id} className="hover:bg-surface">
                    <td className="px-4 py-3 text-[14px] text-ink-muted">
                      {row.metric_type === "SHOPPING_INSIGHT" ? "쇼핑 클릭" : "통합검색"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        tone={row.owner_type === "OWN" ? "indigo" : "slate"}
                      >
                        {row.owner_type === "OWN" ? "자사" : "경쟁사"}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 font-semibold text-ink">
                      {row.group_label}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                      {row.cumulative_index_sum.toFixed(1)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {row.share_of_search_pct.toFixed(1)}%
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        row.growth_rate_pct >= 0
                          ? "text-ink"
                          : "text-negative"
                      }`}
                    >
                      {row.growth_rate_pct >= 0 ? "+" : ""}
                      {row.growth_rate_pct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                      {row.peak_date ?? "-"} ({row.peak_value})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )
      )}

      {/* TAB 3: SNS TOP 5 */}
      {subTab === "SNS_TOP5" && (
        isCollecting && bundle.sns_top_posts.length === 0 ? (
          <SnsTop5Skeleton />
        ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-line bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "ALL", label: `전체 (${snsScopeCounts.total})` },
                    { key: "OWN", label: `자사 · ${bundle.project.brand_name} (${snsScopeCounts.own})` },
                    { key: "COMPETITOR", label: `경쟁사 (${snsScopeCounts.comp})` },
                    { key: "COLLAB", label: `협업·광고 (${snsScopeCounts.collab})` },
                    ...(snsScopeCounts.keyword > 0
                      ? [{ key: "KEYWORD", label: `키워드 발굴 (${snsScopeCounts.keyword})` } as const]
                      : []),
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSnsFilter(item.key)}
                    className={`h-8 rounded-[8px] px-3 text-[14px] transition-colors cursor-pointer ${
                      snsFilter === item.key
                        ? "bg-ink text-white"
                        : "border border-line bg-white text-ink-muted hover:bg-surface"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <span className="hidden h-5 w-px bg-line md:inline-block" />

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSnsPlatformFilter("ALL")}
                  className={`h-8 rounded-[8px] px-2.5 text-[14px] transition-colors cursor-pointer ${
                    snsPlatformFilter === "ALL"
                      ? "border border-ink bg-surface font-semibold text-ink"
                      : "border border-line bg-white text-ink-muted hover:text-ink"
                  }`}
                >
                  전체 플랫폼
                </button>
                {Object.entries(snsScopeCounts.byPlatform)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([plat, count]) => {
                    const meta = getPlatformBadgeMeta(plat);
                    const PlatIcon = meta.Icon;
                    const active = snsPlatformFilter === plat;
                    return (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => setSnsPlatformFilter(plat)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-[14px] transition-colors cursor-pointer ${
                          active
                            ? meta.pillClass
                            : "border-line bg-white text-ink-muted hover:bg-surface"
                        }`}
                      >
                        <PlatIcon className={`h-3.5 w-3.5 ${active ? "" : meta.iconClass}`} />
                        <span>{meta.label}</span>
                        <span className="text-[14px] opacity-75 tabular-nums">({count})</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            <span className="text-[14px] text-ink-subtle">
              카드형 피드는 조회수 0을 숨기고 좋아요 · 댓글 중심으로 표시합니다.
            </span>
          </div>

          <CreativeSummaryPanel summary={bundle.sns_creative_summary} />

          {groupedSnsByCompany.length === 0 ? (
            <div className="rounded-[8px] border border-dashed border-line bg-white py-14 text-center text-[14px] text-ink-subtle">
              해당 조건의 SNS 인기 게시물이 없습니다.
            </div>
          ) : (
            <div className="space-y-5">
              {groupedSnsByCompany.map((company) => {
                const isOwn = company.role === "OWN";
                const isComp = company.role === "COMPETITOR";
                return (
                  <section
                    key={company.key}
                    className="overflow-hidden rounded-[8px] border border-line bg-white"
                  >
                    {/* Company Section Header Banner */}
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3.5"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`rounded-[8px] px-2 py-0.5 text-[14px] font-semibold ${
                            isOwn
                              ? "bg-emphasis text-white"
                              : isComp
                                ? "bg-ink text-white"
                                : "border border-line bg-white text-ink-muted"
                          }`}
                        >
                          {company.roleLabel}
                        </span>
                        <h3 className="text-[16px] font-semibold text-ink">
                          {company.role === "KEYWORD" ? `'${company.brandLabel}' 검색` : company.brandLabel}
                        </h3>
                        <span className="text-[14px] text-ink-muted tabular-nums">
                          총 {company.totalCount}건
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {company.platforms.map((lane) => {
                          const meta = getPlatformBadgeMeta(lane.platform);
                          const PlatIcon = meta.Icon;
                          return (
                            <span
                              key={lane.platform}
                              className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[14px] font-semibold ${meta.pillClass}`}
                            >
                              <PlatIcon className="h-3 w-3" />
                              {meta.label} {lane.posts.length}건
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Platform Lanes within Company */}
                    <div className="divide-y divide-line">
                      {company.platforms.map((lane) => {
                        const platMeta = getPlatformBadgeMeta(lane.platform);
                        const PlatIcon = platMeta.Icon;
                        return (
                          <div key={lane.platform} className="p-5 space-y-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[14px] font-semibold ${platMeta.pillClass}`}
                                >
                                  <ChannelGlyph channelKey={normalizeChannelKey(lane.platform)} size={14} />
                                  {platMeta.label}
                                </span>
                                <span className="text-[14px] font-semibold text-ink">
                                  {company.role === "KEYWORD"
                                    ? `'${company.brandLabel}' · ${platMeta.label} 발굴 ${lane.posts.length}건`
                                    : `${company.brandLabel} · ${platMeta.label} 인기 TOP ${lane.posts.length}`}
                                </span>
                              </div>
                              <span className="text-[14px] text-ink-subtle">
                                {company.role === "KEYWORD"
                                  ? "공식 계정 밖 · 하루 평균 조회 순"
                                  : "참여 지표 산식 정렬"}
                              </span>
                            </div>

                            <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                              {lane.posts.map((post: SnsTopPost) => {
                                const isKeyword = post.rank_kind === "KEYWORD";
                                // 키워드 발굴 게시물은 자기 최근 증가 배수(2배 이상)를 급증 배지로 쓴다
                                const breakout = isKeyword
                                  ? (post.recent_growth_ratio ?? 0) >= 2
                                    ? post
                                    : undefined
                                  : breakoutByUrl.get(post.post_url);
                                const isBreakoutOnly = post.rank_kind === "BREAKOUT";
                                const keywordAuthor = isKeyword ? keywordAuthorOf(post) : "";
                                // 유튜브 검색 결과는 좋아요·댓글 수를 주지 않는다 — 0 으로 보이지 않게 숨긴다
                                const hideReactions = isKeyword && post.likes + post.comments === 0;
                                const shares = post.shares ?? 0;
                                // 급성장 근거: 누적 배수와 최근 증가 배수 중 큰 쪽
                                const cumRatio = breakout?.breakout_ratio ?? 0;
                                const recentRatio = breakout?.recent_growth_ratio ?? 0;
                                const badgeRatio = Math.max(cumRatio, recentRatio);
                                const badgeIsRecent = recentRatio > cumRatio;
                                const basisWord = (breakout ?? post).growth_basis === "reactions" ? "반응" : "조회";
                                const recentDelta = post.recent_delta ?? null;
                                return (
                                <article
                                  key={post.id}
                                  className={`flex flex-col overflow-hidden rounded-[8px] border bg-white ${
                                    post.rank_order === 1
                                      ? isOwn
                                        ? "border-emphasis-line"
                                        : "border-line"
                                      : "border-line"
                                  }`}
                                >

                                  {/* Card Header */}
                                  <div className="flex items-center justify-between border-b border-line bg-surface px-3.5 py-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`shrink-0 rounded-[8px] px-1.5 py-0.5 text-[14px] font-semibold text-white tabular-nums ${
                                          post.rank_order === 1 && isOwn
                                            ? "bg-emphasis"
                                            : "bg-ink"
                                        }`}
                                      >
                                        {isKeyword
                                          ? `키워드 ${post.rank_order}`
                                          : isBreakoutOnly
                                            ? `급성장 ${post.rank_order}`
                                            : `TOP ${post.rank_order}`}
                                      </span>
                                      <span className="truncate text-[14px] font-semibold text-ink">
                                        {isKeyword ? keywordAuthor || post.brand_label : post.brand_label}
                                      </span>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      {breakout && badgeRatio > 0 ? (
                                        <span
                                          className="inline-flex items-center gap-1 rounded-[8px] border border-emphasis-line bg-emphasis-soft px-1.5 py-0.5 text-[12px] font-semibold text-emphasis tabular-nums"
                                          title={
                                            badgeIsRecent
                                              ? `직전 수집 이후 하루 평균 ${basisWord} 증가량이 계정 평소(중앙값)의 ${recentRatio.toFixed(1)}배`
                                              : `계정 기간 내 게시물 중앙값 대비 ${basisWord} ${cumRatio.toFixed(1)}배${
                                                  breakout.views_per_day
                                                    ? ` · 하루 평균 ${basisWord} ${Math.round(breakout.views_per_day).toLocaleString()}`
                                                    : ""
                                                }`
                                          }
                                        >
                                          <TrendingUp className="h-3 w-3" />
                                          {badgeIsRecent ? "최근 급증" : "급성장"} {badgeRatio.toFixed(1)}배
                                        </span>
                                      ) : null}
                                      {post.is_creator_collab && (
                                        <span className="rounded-[8px] border border-emphasis-line bg-emphasis-soft px-1.5 py-0.5 text-[12px] font-semibold text-emphasis">
                                          협업
                                        </span>
                                      )}
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-[8px] border px-1.5 py-0.5 text-[12px] font-semibold ${platMeta.pillClass}`}
                                      >
                                        <PlatIcon className="h-2.5 w-2.5" />
                                        {platMeta.label}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Card Body */}
                                  <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                                    <div className="space-y-2.5">
                                      {post.media_url && (
                                        <div className="aspect-[16/9] w-full overflow-hidden rounded-[8px] border border-line bg-surface">
                                          <img
                                            src={post.media_url}
                                            alt={post.caption.slice(0, 40) || post.brand_label}
                                            className="h-full w-full object-cover"
                                            onError={(e) => {
                                              (e.currentTarget as HTMLImageElement).style.display = "none";
                                            }}
                                          />
                                        </div>
                                      )}
                                      <p className="line-clamp-2 text-[14px] leading-relaxed text-ink">
                                        {stripMarkdownInline(post.caption) || "(캡션 없음)"}
                                      </p>
                                      <CreativeScoreRow creative={post.creative} />
                                    </div>

                                    {/* Metrics Footer */}
                                    <div className="flex items-center justify-between border-t border-line pt-2.5 text-[14px] text-ink-muted">
                                      <div className="flex items-center gap-2.5 tabular-nums">
                                        {post.views > 0 && (
                                          <span className="inline-flex items-center gap-1 font-semibold text-ink">
                                            <Eye className="h-3.5 w-3.5 text-ink-muted" />
                                            {post.views.toLocaleString()}
                                          </span>
                                        )}
                                        {!hideReactions && (
                                          <>
                                            <span className="inline-flex items-center gap-1">
                                              <Heart className="h-3.5 w-3.5 text-negative" />
                                              {post.likes.toLocaleString()}
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                              <MessageCircle className="h-3.5 w-3.5 text-ink-subtle" />
                                              {post.comments.toLocaleString()}
                                            </span>
                                          </>
                                        )}
                                        {isKeyword && post.views_per_day ? (
                                          <span className="text-ink-subtle" title="게시 후 하루 평균 조회">
                                            일평균 {Math.round(post.views_per_day).toLocaleString()}
                                          </span>
                                        ) : null}
                                        {shares > 0 && (
                                          <span className="inline-flex items-center gap-1" title="공유 수">
                                            <Share2 className="h-3.5 w-3.5 text-ink-subtle" />
                                            {shares.toLocaleString()}
                                          </span>
                                        )}
                                        {recentDelta !== null && recentDelta > 0 && (
                                          <span
                                            className={`inline-flex items-center gap-0.5 ${
                                              post.recent_growth_ratio ? "font-semibold text-emphasis" : "text-ink-subtle"
                                            }`}
                                            title={`직전 수집(${Math.round(post.recent_interval_hours ?? 0)}시간 전) 대비 ${basisWord} +${recentDelta.toLocaleString()}${
                                              post.recent_growth_pct != null ? ` (+${post.recent_growth_pct}%)` : ""
                                            }`}
                                          >
                                            <TrendingUp className="h-3.5 w-3.5" />+
                                            {post.recent_growth_pct != null && post.recent_growth_pct >= 1
                                              ? `${Math.round(post.recent_growth_pct)}%`
                                              : recentDelta.toLocaleString()}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[14px] tabular-nums text-ink-subtle">
                                          {post.published_at}
                                        </span>
                                        {post.post_url && (
                                          <a
                                            href={post.post_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            aria-label="원문 게시물 열기"
                                            className="text-ink-subtle hover:text-ink"
                                          >
                                            <ExternalLink className="h-3 w-3" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </article>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
        )
      )}

      {/* TAB 4: 광고제 수상작 Case Study */}
      {subTab === "AWARD_CASES" && (
        <AwardCasesPanel projectId={bundle.project.id} cases={bundle.award_cases} />
      )}

      {/* Highlight Spans Source Drawer */}
      <SourceViewerDrawer
        source={liveActiveSource}
        onClose={() => setActiveSource(null)}
        footer={
          liveActiveSource ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge
                  tone={getReviewBadgeProps(liveActiveSource.review_status).tone}
                  dot
                >
                  {getReviewBadgeProps(liveActiveSource.review_status).label}
                </StatusBadge>
                {liveActiveSource.author && (
                  <span className="text-[14px] text-ink-subtle">
                    작성: {liveActiveSource.author}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    bulkUpdateSourceStatus(bundle.project.id, {
                      sourceIds: [liveActiveSource.id],
                      reviewStatus: "REJECTED",
                    });
                    pushToast({
                      tone: "info",
                      title: "해당 자료를 제외 처리했습니다.",
                    });
                  }}
                  className="h-8 rounded-[8px] border border-line bg-white px-3 text-[14px] text-negative hover:bg-surface cursor-pointer"
                >
                  제외하기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    bulkUpdateSourceStatus(bundle.project.id, {
                      sourceIds: [liveActiveSource.id],
                      reviewStatus: "APPROVED",
                    });
                    pushToast({
                      tone: "success",
                      title: "해당 자료를 장표 근거로 승인했습니다.",
                    });
                  }}
                  className="h-8 rounded-[8px] bg-ink px-3.5 text-[14px] text-white hover:bg-ink-muted cursor-pointer"
                >
                  근거로 승인
                </button>
              </div>
            </div>
          ) : null
        }
      />
    </div>
  );
}
