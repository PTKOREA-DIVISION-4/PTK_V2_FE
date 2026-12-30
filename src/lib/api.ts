import type {
  ProjectApiCostResponse,
  ProjectApiCostTotal,
  AnalysisTrack,
  CommentDiffResponse,
  AwardCase,
  CreativeSummary,
  DataLabSeries,
  ExportRecord,
  JobStatusResponse,
  KeywordGroup,
  MonitorConnectivity,
  MonitorLogsResponse,
  MonitorOverview,
  Project,
  QaFeedback,
  QaFeedbackCategory,
  QaFeedbackScope,
  QaFeedbackStage,
  QaFeedbackStatus,
  QcReport,
  ResearchPlan,
  ReviewStatus,
  SectionCode,
  SlideDraft,
  SnsCreativeScores,
  SnsTopPost,
  SourceFacetCounts,
  SourceItemDetail,
  SummarySplitMode,
  WorkflowMeta,
} from "@/lib/types";

// 브라우저는 같은 도메인으로만 요청한다. 실제 백엔드 주소는 next.config.ts 의 rewrites 가
// 서버 전용 환경변수 API_PROXY_TARGET 으로 전달하므로 번들에 남지 않는다.

// 원문 목록 페이지 크기(서버 최대값)와 안전 상한 (200 × 25 = 5,000건)
const SOURCE_PAGE_SIZE = 200;
const SOURCE_MAX_PAGES = 25;
export const API_BASE_URL = "";

export class ApiError extends Error {
  code: string;
  userActionHint?: string;
  retryable: boolean;
  status: number;

  constructor(params: {
    message: string;
    code?: string;
    userActionHint?: string;
    retryable?: boolean;
    status?: number;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.code = params.code || "API_ERROR";
    this.userActionHint = params.userActionHint;
    this.retryable = Boolean(params.retryable);
    this.status = params.status ?? 500;
  }
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { withIdempotency?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (options.withIdempotency) {
    headers.set("Idempotency-Key", makeIdempotencyKey());
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  let parsed = false;
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown> | null;
      parsed = true;
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errObj = (json?.error as Record<string, unknown> | undefined) ?? json;
    let baseMsg =
      (errObj?.message as string) ||
      (json?.detail as string) ||
      `서버 요청 실패 (HTTP ${res.status})`;
    const details = errObj?.details;
    if (Array.isArray(details) && details.length > 0 && typeof details[0] === "object" && details[0]) {
      const first = details[0] as { loc?: unknown[]; msg?: string };
      const locPath = Array.isArray(first.loc)
        ? first.loc.filter((x) => x !== "body").join(".")
        : "";
      const detailMsg = String(first.msg ?? "").replace(/^Value error,\s*/i, "").trim();
      if (detailMsg) {
        baseMsg = locPath ? `${baseMsg} (${locPath}: ${detailMsg})` : `${baseMsg} (${detailMsg})`;
      }
    }
    throw new ApiError({
      message: baseMsg,
      code: (errObj?.code as string) || `HTTP_${res.status}`,
      userActionHint: errObj?.user_action_hint as string | undefined,
      retryable: Boolean(errObj?.retryable),
      status: res.status,
    });
  }

  // 본문이 JSON `null` 이면 문자열 "null" 이 아니라 null 을 돌려준다 (진행 중 작업 없음)
  return (parsed ? json : text) as T;
}

export function resolveMediaUrl(projectId: string, localPath?: string | null): string | null {
  if (!localPath) return null;
  const filename = localPath.split(/[\\/]/).pop();
  if (!filename) return null;
  return `${API_BASE_URL}/media/${encodeURIComponent(projectId)}/${encodeURIComponent(filename)}`;
}

export function getExportDownloadUrl(projectId: string, exportId: string): string {
  return `${API_BASE_URL}/api/v1/projects/${encodeURIComponent(projectId)}/exports/${encodeURIComponent(exportId)}/download`;
}

export interface BackendProjectSummaryResponse {
  project: Project;
  workflow_meta: WorkflowMeta;
  api_readiness: Record<string, boolean>;
}

export interface BackendKeywordRecommendResponse {
  recommended_groups: Array<{
    group_type: "OWN" | "COMPETITOR" | "INDUSTRY";
    label: string;
    keywords: string[];
    hashtags: string[];
  }>;
  suggested_naver_shopping_category_id: string | null;
  suggested_analysis_track: AnalysisTrack;
}

export interface BackendSourceListResponse {
  items: Array<{
    id: string;
    section_code: SectionCode;
    provider: SourceItemDetail["provider"];
    channel: string;
    title: string;
    source_url?: string | null;
    author?: string | null;
    published_at?: string | null;
    evidence_quote?: string | null;
    sentiment: SourceItemDetail["sentiment"];
    voc_keyword?: string | null;
    brand_excluded?: boolean;
    review_status: ReviewStatus;
    has_media: boolean;
    thumbnail_path?: string | null;
  }>;
  facets: SourceFacetCounts;
  total: number;
  page: number;
  page_size: number;
}

export interface BackendSnsPostItem {
  id: string;
  owner_type: "OWN" | "COMPETITOR" | "INDUSTRY";
  brand_label: string;
  platform: SnsTopPost["platform"];
  post_url: string;
  caption: string;
  published_at: string;
  views: number;
  likes: number;
  comments: number;
  engagement_score: number;
  rank_order: number;
  is_creator_collab: boolean;
  shares?: number;
  views_per_day?: number | null;
  breakout_ratio?: number | null;
  growth_basis?: "views" | "reactions" | null;
  recent_delta?: number | null;
  recent_growth_pct?: number | null;
  recent_interval_hours?: number | null;
  recent_growth_ratio?: number | null;
  rank_kind?: "TOP" | "BREAKOUT" | "KEYWORD";
  creative?: SnsCreativeScores | null;
  media_asset?: {
    id: string;
    asset_type: string;
    original_url?: string | null;
    local_path: string;
    caption?: string | null;
    annotation_text?: string | null;
    width: number;
    height: number;
    is_valid: boolean;
  } | null;
  key_takeaway?: string | null;
}

export const factbookApi = {
  getMonitorOverview: (adminToken: string) =>
    apiFetch<MonitorOverview>("/api/v1/admin/monitor/overview", {
      headers: { "X-Admin-Token": adminToken },
    }),

  getMonitorConnectivity: (adminToken: string) =>
    apiFetch<MonitorConnectivity>("/api/v1/admin/monitor/connectivity", {
      headers: { "X-Admin-Token": adminToken },
    }),

  getMonitorLogs: (adminToken: string, opts?: { lines?: number; q?: string }) => {
    const params = new URLSearchParams();
    if (opts?.lines) params.set("lines", String(opts.lines));
    if (opts?.q?.trim()) params.set("q", opts.q.trim());
    const qs = params.toString();
    return apiFetch<MonitorLogsResponse>(`/api/v1/admin/monitor/logs${qs ? `?${qs}` : ""}`, {
      headers: { "X-Admin-Token": adminToken },
    });
  },

  getMonitorFeedbacks: (
    adminToken: string,
    opts?: { status?: QaFeedbackStatus; category?: QaFeedbackCategory }
  ) => {
    const params = new URLSearchParams();
    if (opts?.status) params.set("status", opts.status);
    if (opts?.category) params.set("category", opts.category);
    const qs = params.toString();
    return apiFetch<QaFeedback[]>(`/api/v1/admin/monitor/qa-feedbacks${qs ? `?${qs}` : ""}`, {
      headers: { "X-Admin-Token": adminToken },
    });
  },

  updateMonitorFeedbackStatus: (
    adminToken: string,
    feedbackId: string,
    status: QaFeedbackStatus
  ) =>
    apiFetch<QaFeedback>(`/api/v1/admin/monitor/qa-feedbacks/${feedbackId}`, {
      method: "PATCH",
      headers: { "X-Admin-Token": adminToken },
      body: JSON.stringify({ status }),
    }),

  listProjectFeedbacks: (projectId: string) =>
    apiFetch<QaFeedback[]>(`/api/v1/projects/${projectId}/qa-feedbacks`),

  createProjectFeedback: (
    projectId: string,
    payload: {
      scope: QaFeedbackScope;
      stage: QaFeedbackStage;
      slide_id?: string | null;
      slide_order?: number | null;
      slide_type?: string | null;
      section_code?: string | null;
      category: QaFeedbackCategory;
      content: string;
    }
  ) =>
    apiFetch<QaFeedback>(`/api/v1/projects/${projectId}/qa-feedbacks`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteProjectFeedback: (projectId: string, feedbackId: string) =>
    apiFetch<void>(`/api/v1/projects/${projectId}/qa-feedbacks/${feedbackId}`, {
      method: "DELETE",
    }),

  listGlobalFeedbacks: () => apiFetch<QaFeedback[]>("/api/v1/qa-feedbacks"),

  createGlobalFeedback: (payload: {
    scope: QaFeedbackScope;
    stage: QaFeedbackStage;
    category: QaFeedbackCategory;
    content: string;
  }) =>
    apiFetch<QaFeedback>("/api/v1/qa-feedbacks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteGlobalFeedback: (feedbackId: string) =>
    apiFetch<void>(`/api/v1/qa-feedbacks/${feedbackId}`, {
      method: "DELETE",
    }),

  health: () =>
    apiFetch<{ status: string; api_readiness: Record<string, boolean> }>("/health"),

  listProjects: () => apiFetch<Project[]>("/api/v1/projects"),

  listApiCostTotals: () =>
    apiFetch<Record<string, ProjectApiCostTotal>>("/api/v1/projects/api-costs"),

  getProjectApiCosts: (projectId: string) =>
    apiFetch<ProjectApiCostResponse>(`/api/v1/projects/${projectId}/api-costs`),

  getProjectSummary: (projectId: string) =>
    apiFetch<BackendProjectSummaryResponse>(`/api/v1/projects/${projectId}/summary`),

  recommendKeywords: (payload: {
    brand_name: string;
    product_name: string;
    product_category?: string | null;
    industry_category: string;
    competitor_brands: string[];
  }) =>
    apiFetch<BackendKeywordRecommendResponse>("/api/v1/projects/recommend-keywords", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createProject: (payload: {
    name: string;
    brand_name: string;
    product_name: string;
    product_category?: string | null;
    industry_category: string;
    analysis_track?: AnalysisTrack;
    period_start: string;
    period_end: string;
    naver_shopping_category_id?: string | null;
    target_audience?: string | null;
    benchmark_brands?: string[];
    excluded_brands?: string[];
    brief_note?: string | null;
    competitors: { brand_name: string; product_name: string }[];
    sns_accounts: {
      owner_type: "OWN" | "COMPETITOR";
      brand_label: string;
      platform?: SnsTopPost["platform"];
      account_url: string;
      handle?: string;
    }[];
    keyword_groups: Omit<KeywordGroup, "id">[];
  }) =>
    apiFetch<Project>("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProject: (projectId: string, payload: Partial<Project>) =>
    apiFetch<Project>(`/api/v1/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteProject: (projectId: string) =>
    apiFetch<void>(`/api/v1/projects/${projectId}`, { method: "DELETE" }),

  getResearchPlan: (projectId: string) =>
    apiFetch<ResearchPlan & { workflow_meta?: WorkflowMeta }>(
      `/api/v1/projects/${projectId}/research-plan`
    ),

  updateResearchPlan: (
    projectId: string,
    payload: {
      is_confirmed: boolean;
      target_communities?: string[];
      items?: { item_key: string; is_enabled: boolean }[];
    }
  ) =>
    apiFetch<ResearchPlan & { workflow_meta?: WorkflowMeta }>(
      `/api/v1/projects/${projectId}/research-plan`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    ),

  runCollection: (
    projectId: string,
    payload: { force_refresh?: boolean; selected_sources?: string[] | null } = {}
  ) =>
    apiFetch<JobStatusResponse>(`/api/v1/projects/${projectId}/collections/run`, {
      method: "POST",
      withIdempotency: true,
      body: JSON.stringify(payload),
    }),

  retryCollection: (
    projectId: string,
    payload: { subtask_keys: string[]; force_refresh?: boolean }
  ) =>
    apiFetch<JobStatusResponse>(`/api/v1/projects/${projectId}/collections/retry`, {
      method: "POST",
      withIdempotency: true,
      body: JSON.stringify({ force_refresh: true, ...payload }),
    }),

  getJob: (jobId: string) => apiFetch<JobStatusResponse>(`/api/v1/jobs/${jobId}`),

  cancelJob: (jobId: string) =>
    apiFetch<JobStatusResponse>(`/api/v1/jobs/${jobId}/cancel`, { method: "POST" }),

  /** 수집 원문 전체 목록. 서버는 한 번에 200건까지만 주므로 페이지를 이어 받아 합친다 (#134). */
  listSources: async (projectId: string, pageSize = SOURCE_PAGE_SIZE): Promise<BackendSourceListResponse> => {
    const first = await apiFetch<BackendSourceListResponse>(
      `/api/v1/projects/${projectId}/sources?page=1&page_size=${pageSize}`
    );
    const items = [...first.items];
    let lastCount = first.items.length;
    for (let page = 2; page <= SOURCE_MAX_PAGES; page += 1) {
      if (items.length >= first.total || lastCount < pageSize) break;
      const next = await apiFetch<BackendSourceListResponse>(
        `/api/v1/projects/${projectId}/sources?page=${page}&page_size=${pageSize}`
      );
      if (next.items.length === 0) break;
      items.push(...next.items);
      lastCount = next.items.length;
    }
    return { ...first, items, page: 1, page_size: items.length };
  },

  getSourceDetail: (projectId: string, sourceId: string) =>
    apiFetch<SourceItemDetail>(`/api/v1/projects/${projectId}/sources/${sourceId}`),

  bulkUpdateSources: (
    projectId: string,
    payload: {
      source_ids?: string[];
      review_status: ReviewStatus;
      filter_section?: SectionCode;
      filter_channel?: string;
      filter_all_matching?: boolean;
    }
  ) =>
    apiFetch<{ updated_count: number; review_status: ReviewStatus; facets: SourceFacetCounts }>(
      `/api/v1/projects/${projectId}/sources/bulk`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  getDatalab: (projectId: string) =>
    apiFetch<{
      project_id: string;
      search_trends: DataLabSeries[];
      shopping_insights: DataLabSeries[];
      methodology_summary: string;
    }>(`/api/v1/projects/${projectId}/datalab`),

  getSnsTop5: (projectId: string) =>
    apiFetch<{
      project_id: string;
      own_top_posts: BackendSnsPostItem[];
      competitor_top_posts: BackendSnsPostItem[];
      creator_collabs: BackendSnsPostItem[];
      breakout_posts?: BackendSnsPostItem[];
      keyword_posts?: BackendSnsPostItem[];
      creative_summary?: CreativeSummary | null;
    }>(`/api/v1/projects/${projectId}/sns-top5`),

  getAwardCases: (projectId: string) =>
    apiFetch<{ project_id: string; cases: AwardCase[] }>(
      `/api/v1/projects/${projectId}/award-cases`
    ),

  generateSlides: (
    projectId: string,
    payload: { summary_split_mode?: SummarySplitMode; use_approved_only?: boolean } = {}
  ) =>
    apiFetch<SlideDraft[]>(`/api/v1/projects/${projectId}/slides/generate`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateSlidesAsync: (
    projectId: string,
    payload: { summary_split_mode?: SummarySplitMode; use_approved_only?: boolean } = {}
  ) =>
    apiFetch<JobStatusResponse>(`/api/v1/projects/${projectId}/slides/generate-async`, {
      method: "POST",
      withIdempotency: true,
      body: JSON.stringify(payload),
    }),

  getCollectionStatus: (projectId: string) =>
    apiFetch<JobStatusResponse | null>(
      `/api/v1/projects/${projectId}/collections/status`
    ),
  getSlideGenerationStatus: (projectId: string) =>
    apiFetch<JobStatusResponse | null>(
      `/api/v1/projects/${projectId}/slides/generation-status`
    ),

  listSlides: (projectId: string) =>
    apiFetch<SlideDraft[]>(`/api/v1/projects/${projectId}/slides`),

  updateSlide: (projectId: string, slideId: string, payload: Partial<SlideDraft>) =>
    apiFetch<SlideDraft>(`/api/v1/projects/${projectId}/slides/${slideId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  applyComment: (
    projectId: string,
    slideId: string,
    payload: { raw_comment: string; auto_apply?: boolean }
  ) =>
    apiFetch<CommentDiffResponse>(
      `/api/v1/projects/${projectId}/slides/${slideId}/apply-comment`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  decideComment: (
    projectId: string,
    slideId: string,
    commentId: string,
    decision: "APPLY" | "REVERT"
  ) =>
    apiFetch<SlideDraft>(
      `/api/v1/projects/${projectId}/slides/${slideId}/comments/${commentId}/decide`,
      {
        method: "POST",
        body: JSON.stringify({ decision }),
      }
    ),

  updateSummarySplit: (projectId: string, summary_split_mode: SummarySplitMode) =>
    apiFetch<SlideDraft[]>(`/api/v1/projects/${projectId}/summary-split`, {
      method: "PATCH",
      body: JSON.stringify({ summary_split_mode }),
    }),

  approveSection: (projectId: string, sectionCode: SectionCode) =>
    apiFetch<{ section_code: SectionCode; approved_slide_count: number }>(
      `/api/v1/projects/${projectId}/sections/${sectionCode}/approve`,
      { method: "POST" }
    ),

  runQc: (projectId: string) =>
    apiFetch<QcReport>(`/api/v1/projects/${projectId}/exports/qc`, { method: "POST" }),

  createPptxExport: (projectId: string, allow_warnings = true) =>
    apiFetch<ExportRecord>(`/api/v1/projects/${projectId}/exports/pptx`, {
      method: "POST",
      body: JSON.stringify({ allow_warnings }),
    }),

  listExports: (projectId: string) =>
    apiFetch<ExportRecord[]>(`/api/v1/projects/${projectId}/exports`),
};
