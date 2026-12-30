export type SectionCode =
  | "0_OVERVIEW"
  | "1_OWN"
  | "2_MARKET"
  | "3_COMPETITOR"
  | "4_CONSUMER"
  | "5_TREND_BENCHMARK"
  | "5_SUMMARY_CONCLUSION";

export const SECTION_ORDER: SectionCode[] = [
  "0_OVERVIEW",
  "1_OWN",
  "2_MARKET",
  "3_COMPETITOR",
  "4_CONSUMER",
  "5_TREND_BENCHMARK",
  "5_SUMMARY_CONCLUSION",
];

export type AnalysisTrack = "REVIEW_CENTRIC" | "MARKET_CENTRIC";

export type ProjectStage = "SETUP" | "PLAN" | "COLLECT" | "REVIEW" | "EXPORT";

export type SummarySplitMode = "SPLIT_2" | "SPLIT_4";

export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export type SlideReviewStatus = "NEEDS_REVIEW" | "COMMENT_APPLIED" | "APPROVED";

export type JobStatus =
  | "PENDING"
  | "RUNNING"
  | "PARTIAL_SUCCESS"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type QcSeverity = "PASS" | "WARNING" | "BLOCKER";

export type OwnerType = "OWN" | "COMPETITOR" | "INDUSTRY";

export type SnsPlatform = "INSTAGRAM" | "YOUTUBE" | "TIKTOK" | "X" | "FACEBOOK" | "OTHER";

export type KeywordGroupType = "OWN" | "COMPETITOR" | "INDUSTRY";

export const SECTION_LABELS: Record<SectionCode, string> = {
  "0_OVERVIEW": "0. 핵심 요약",
  "1_OWN": "1. 자사 분석",
  "2_MARKET": "2. 시장 분석",
  "3_COMPETITOR": "3. 경쟁사 분석",
  "4_CONSUMER": "4. 소비자 분석",
  "5_TREND_BENCHMARK": "5. 트렌드 동향 분석",
  "5_SUMMARY_CONCLUSION": "6. 현황 요약 및 결론",
};

export interface CompetitorTarget {
  id: string;
  brand_name: string;
  product_name: string;
  display_order: number;
}

export interface SnsAccount {
  id: string;
  owner_type: "OWN" | "COMPETITOR";
  brand_label: string;
  platform: SnsPlatform;
  account_url: string;
  handle: string;
}

export interface KeywordGroup {
  id: string;
  group_type: KeywordGroupType;
  label: string;
  keywords: string[];
  hashtags: string[];
}

export interface Project {
  id: string;
  name: string;
  brand_name: string;
  product_name: string;
  /** 제품 카테고리 (예: 비빔 라면). 장표의 '국내 ○○ 시장' 문구에 쓰인다. 이전 프로젝트는 null */
  product_category?: string | null;
  industry_category: string;
  analysis_track: AnalysisTrack;
  period_start: string;
  period_end: string;
  current_stage: ProjectStage;
  summary_split_mode: SummarySplitMode;
  naver_shopping_category_id?: string | null;
  target_audience?: string | null;
  benchmark_brands?: string[];
  /** 분석에서 제외할 브랜드 (이름이 비슷한 계열 브랜드). 최대 6개 */
  excluded_brands?: string[];
  brief_note?: string | null;
  competitors: CompetitorTarget[];
  sns_accounts: SnsAccount[];
  keyword_groups: KeywordGroup[];
  created_at: string;
  updated_at: string;
}

export interface ResearchPlanItem {
  id: string;
  section_code: SectionCode;
  item_key: string;
  title: string;
  description: string;
  data_sources: string[];
  is_enabled: boolean;
  display_order: number;
}

export interface ResearchPlan {
  id: string;
  project_id: string;
  analysis_track: AnalysisTrack;
  is_confirmed: boolean;
  target_communities: string[];
  estimated_duration_seconds: number;
  items: ResearchPlanItem[];
}

export interface HighlightSpan {
  start: number;
  end: number;
  quote: string;
}

export interface SourceMediaAsset {
  id: string;
  asset_type: string;
  original_url?: string | null;
  local_path: string;
  image_url?: string | null;
  caption?: string | null;
  annotation_text?: string | null;
  width: number;
  height: number;
  is_valid: boolean;
}

export interface SourceItemDetail {
  id: string;
  section_code: SectionCode;
  provider: "PERPLEXITY" | "SCRAPECREATORS" | "APIFY" | "NAVER_DATALAB" | "KOSIS";
  channel: string;
  title: string;
  content: string;
  source_url?: string | null;
  author?: string | null;
  published_at?: string | null;
  evidence_quote?: string | null;
  highlight_spans: HighlightSpan[];
  sentiment: "POSITIVE" | "NEGATIVE" | "NEUTRAL" | "MIXED";
  /** 소비자 게시글 반응 키워드 (같은 뜻끼리 묶은 대표 키워드). 판정 전·중립이면 없음 */
  voc_keyword?: string | null;
  /** 분석 제외 브랜드 원문으로 판정돼 장표 생성에서 빠지는 원문 (판정은 장표 생성 때) */
  brand_excluded?: boolean;
  review_status: ReviewStatus;
  has_media: boolean;
  thumbnail_path?: string | null;
  thumbnail_url?: string | null;
  media_assets?: SourceMediaAsset[];
}

export interface SourceFacetCounts {
  total: number;
  by_review_status: Record<string, number>;
  by_section: Record<string, number>;
  by_channel: Record<string, number>;
  by_provider: Record<string, number>;
}

export interface DataLabPoint {
  period: string;
  ratio: number;
}

export interface DataLabSeries {
  id: string;
  metric_type: "SEARCH_TREND" | "SHOPPING_INSIGHT";
  group_label: string;
  owner_type: OwnerType;
  period_start: string;
  period_end: string;
  time_unit: string;
  points: DataLabPoint[];
  cumulative_index_sum: number;
  share_of_search_pct: number;
  growth_rate_pct: number;
  peak_date: string | null;
  peak_value: number;
  methodology_note: string;
}

export interface SnsTopPost {
  id: string;
  /** INDUSTRY = 키워드·해시태그 검색으로 찾은 공식 계정 밖 콘텐츠 (brand_label 은 걸린 검색어) */
  owner_type: "OWN" | "COMPETITOR" | "INDUSTRY";
  brand_label: string;
  platform: SnsPlatform;
  post_url: string;
  caption: string;
  published_at: string;
  views: number;
  likes: number;
  comments: number;
  engagement_score: number;
  rank_order: number;
  is_creator_collab: boolean;
  thumbnail_accent: string;
  media_url?: string | null;
  key_takeaway: string;
  /** 공유 수 — TikTok·Facebook 공유, X 리트윗+인용 (인스타그램·유튜브는 0) */
  shares?: number;
  /** 게시 후 하루 평균 조회 (growth_basis 가 reactions 면 좋아요+댓글+공유) */
  views_per_day?: number | null;
  /** 같은 계정 기간 내 게시물 중앙값 대비 배수 */
  breakout_ratio?: number | null;
  growth_basis?: "views" | "reactions" | null;
  /** 직전 수집 대비 증가량 (growth_basis 기준 수치) — 직전 수집이 없으면 null */
  recent_delta?: number | null;
  /** 직전 수집 대비 증가율(%) */
  recent_growth_pct?: number | null;
  /** 직전 수집과의 간격(시간) */
  recent_interval_hours?: number | null;
  /** 하루 평균 최근 증가량의 계정 중앙값 대비 배수 — 직전 대비 10% 이상 늘었을 때만 */
  recent_growth_ratio?: number | null;
  /** TOP = 누적 반응 TOP 5, BREAKOUT = 계정 평소 대비 급성장 게시물, KEYWORD = 키워드·해시태그 발굴 콘텐츠 */
  rank_kind?: "TOP" | "BREAKOUT" | "KEYWORD";
  /** 크리에이티브 5기준 평가 (creative_analysis 수집 전이면 null) */
  creative?: SnsCreativeScores | null;
}

/** 크리에이티브 5기준 키 — BE creative_analysis_service.CREATIVE_CRITERIA 와 같은 순서 */
export const CREATIVE_CRITERIA = [
  { key: "visual", label: "비주얼·연출", short: "비주얼" },
  { key: "storytelling", label: "기획·스토리텔링", short: "기획" },
  { key: "season_context", label: "시즌·문화 맥락", short: "시즌" },
  { key: "meme_trend", label: "밈·트렌드 활용", short: "밈" },
  { key: "engagement", label: "참여·확산 유도", short: "참여" },
] as const;

export type CreativeCriterionKey = (typeof CREATIVE_CRITERIA)[number]["key"];

export interface SnsCreativeScores {
  scores: Partial<Record<CreativeCriterionKey, { score: number; reason: string }>>;
  summary: string;
  /** 썸네일을 함께 보고 평가했는지 */
  used_image: boolean;
}

export interface SeasonMemeCase {
  brand: string;
  campaign: string;
  season_context: string;
  meme_usage: string;
  performance: string;
  implication: string;
  source_url: string;
}

export interface CreativeSummary {
  headcopy: string;
  patterns: string[];
  cases: SeasonMemeCase[];
}

/** 광고제 수상작 Case Study 11개 항목 — BE award_case_service.AWARD_CASE_ITEMS 와 같은 순서·이름 */
export const AWARD_CASE_ITEMS = [
  { key: "background", label: "Campaign Background", desc: "캠페인 추진 배경 및 시장 상황" },
  { key: "objective", label: "Objective", desc: "캠페인 목적 및 해결 과제" },
  { key: "insight", label: "Consumer Insight", desc: "타깃 소비자 인사이트" },
  { key: "creative_idea", label: "Creative Idea", desc: "핵심 크리에이티브 아이디어 및 기획 의도" },
  { key: "storytelling", label: "Storytelling", desc: "영상 도입부·내용 전개·결말 구성 방식" },
  { key: "usp", label: "Unique Selling Point", desc: "제품 및 브랜드 핵심 차별점 소구 방식" },
  { key: "visual_production", label: "Visual & Production", desc: "비주얼, 영상 연출, 편집 및 제작 완성도" },
  { key: "differentiation", label: "Differentiation", desc: "기존 캠페인 대비 차별화 포인트" },
  { key: "why", label: "Why", desc: "수상 및 우수 사례 선정 이유와 객관적 근거" },
  { key: "performance", label: "Performance", desc: "캠페인 성과 및 소비자 반응" },
  { key: "implication", label: "Implication", desc: "향후 마케팅 및 콘텐츠 기획 업무 적용 시사점" },
] as const;

export type AwardCaseItemKey = (typeof AWARD_CASE_ITEMS)[number]["key"];

/** 출처를 확인하지 못한 항목의 본문 — BE NO_PUBLIC_DATA */
export const AWARD_NO_PUBLIC_DATA = "공개 자료 없음";

export interface AwardCase {
  rank_order: number;
  brand: string;
  campaign: string;
  /** 광고제·연도·부문·등급 */
  award: string;
  headline: string;
  /** 출처가 없으면 text 는 "공개 자료 없음", source_url 은 null */
  items: Partial<Record<AwardCaseItemKey, { text: string; source_url?: string | null }>>;
  case_film_url?: string | null;
  images: { local_path: string; caption: string; source_url?: string | null }[];
  sources: string[];
}

export interface KpiCard {
  label: string;
  value: string;
  delta?: string | null;
  basis?: string | null;
  /** 수치 출처 이름 (언론사·기관) */
  source_name?: string | null;
  /** 수치 원문 링크. BE 가 실제 수집한 근거 URL 과 일치할 때만 채운다 */
  source_url?: string | null;
}

export interface SlideBullet {
  claim: string;
  evidence_quote?: string | null;
  source_name?: string | null;
  source_url?: string | null;
  fact_id?: string | null;
}

export interface SlideTable {
  headers: string[];
  rows: string[][];
}

export interface SlideVisualAsset {
  asset_type: string;
  title: string;
  local_path?: string | null;
  caption?: string | null;
  annotation_text?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AsIsToBeContent {
  as_is_points: string[];
  key_issues: string[];
  to_be_directions: string[];
  linked_fact_ids: string[];
}

/** 장표 한 요소(차트·표·핵심 발견)가 어떤 원문으로 만들어졌는지 (BE evidence_map) */
export interface EvidenceGroup {
  element: "CHART" | "TABLE" | "BULLETS" | string;
  label: string;
  /** QUANT: 게시글 건수 집계 · QUAL: 원문 인용 또는 AI 요약 */
  data_type: "QUANT" | "QUAL" | string;
  method: string;
  ai_written: boolean;
  /** 이 요소에 직접 쓰인 원문 id */
  source_ids: string[];
  /** AI 가 참고만 한 원문 id */
  reference_source_ids: string[];
}

export interface SlideDraft {
  id: string;
  project_id: string;
  section_code: SectionCode;
  slide_order: number;
  slide_type: string;
  title: string;
  headcopy: string;
  kpi_cards: KpiCard[];
  bullets: SlideBullet[];
  table?: SlideTable | null;
  visual_assets: SlideVisualAsset[];
  as_is_to_be?: AsIsToBeContent | null;
  footnote?: string | null;
  /** 요소별 근거 지도. 이 기능 이전에 만든 장표는 비어 있다 */
  evidence_map?: EvidenceGroup[];
  review_status: SlideReviewStatus;
  latest_comment_status?: string | null;
  qc_flag?: string | null;
  updated_at: string;
}

export interface CommentDiffPayload {
  headcopy: string;
  bullets: SlideBullet[];
  as_is_to_be?: AsIsToBeContent | null;
}

export interface CommentDiffResponse {
  comment_id: string;
  slide_id: string;
  raw_comment: string;
  refined_comment: string;
  status: "PREVIEW_READY" | "APPLIED" | "REVERTED";
  before_draft: CommentDiffPayload;
  after_draft: CommentDiffPayload;
}

export interface JobSubtask {
  id: string;
  subtask_key: string;
  label: string;
  status: JobStatus;
  progress_pct: number;
  collected_count: number;
  error_message?: string | null;
}

export interface JobStatusResponse {
  id: string;
  project_id: string;
  job_type: string;
  status: JobStatus;
  progress_pct: number;
  logs: string[];
  subtasks: JobSubtask[];
}

export interface QcCheckItem {
  gate_code: string;
  severity: QcSeverity;
  message: string;
  target_section?: SectionCode | null;
  target_slide_id?: string | null;
  user_action_hint?: string | null;
}

export interface QcReport {
  project_id: string;
  overall_status: QcSeverity;
  can_export: boolean;
  summary_split_mode: SummarySplitMode;
  total_slides_checked: number;
  present_sections: SectionCode[];
  missing_sections: SectionCode[];
  checks: QcCheckItem[];
}

export interface ExportRecord {
  id: string;
  project_id: string;
  qc_status: QcSeverity;
  qc_report?: QcReport;
  summary_split_mode: SummarySplitMode;
  slide_count: number;
  file_size_bytes: number;
  download_filename: string;
  download_url?: string | null;
  created_at: string;
}

export interface WorkflowMeta {
  current_stage: ProjectStage;
  plan_confirmed: boolean;
  total_sources_count: number;
  pending_sources_count: number;
  approved_sources_count: number;
  rejected_sources_count: number;
  total_slides_count: number;
  approved_slides_count: number;
  unreviewed_slides_count: number;
  missing_sections: SectionCode[];
  can_export: boolean;
  next_step_hint: string;
}

export interface ProjectBundle {
  project: Project;
  plan: ResearchPlan;
  sources: SourceItemDetail[];
  datalab: DataLabSeries[];
  sns_top_posts: SnsTopPost[];
  /** 급성장 게시물 (누적 TOP 5 와 같은 게시물이 겹칠 수 있음) */
  sns_breakout_posts?: SnsTopPost[];
  /** 키워드·해시태그 검색으로 찾은 공식 계정 밖 인기·급성장 콘텐츠 */
  sns_keyword_posts?: SnsTopPost[];
  /** 크리에이티브 종합 — 공통 패턴·시즌·밈 우수 사례 (수집 전이면 null) */
  sns_creative_summary?: CreativeSummary | null;
  /** 광고제 수상작·우수 캠페인 Case Study (award_case_study 수집 전이면 빈 목록) */
  award_cases?: AwardCase[];
  slides: SlideDraft[];
  last_job: JobStatusResponse;
  slide_gen_job?: JobStatusResponse | null;
  exports: ExportRecord[];
  active_comment_diffs: Record<string, CommentDiffResponse>;
  workflow_meta?: WorkflowMeta;
  loaded?: boolean;
}

// ---- 팩트북별 API 비용 (백엔드 /api-costs, 원화는 호출 시점 환율 기준) ----
export interface ApiCostBucket {
  calls: number;
  cost_usd: number;
  cost_krw: number;
  /** 금액을 확인하지 못한 호출 수 (합계에 포함되지 않음) */
  unknown_calls: number;
}

export interface ProjectApiCostResponse {
  project_id: string;
  has_records: boolean;
  total: ApiCostBucket;
  by_provider: (ApiCostBucket & { provider: string; label: string; basis: string[] })[];
  by_stage: (ApiCostBucket & { stage: string })[];
  first_call_at: string | null;
  last_call_at: string | null;
  fx_rate_min: number | null;
  fx_rate_max: number | null;
}

export interface ProjectApiCostTotal {
  cost_krw: number;
  calls: number;
  unknown_calls: number;
}

// ---- 운영 모니터링 (백엔드 /admin/monitor, 관리자 토큰 필요) ----
export interface MonitorCostBucket {
  cost_krw: number;
  calls: number;
  unknown_calls: number;
}

export interface MonitorJobBase {
  id: string;
  project_id: string;
  project_name: string;
  job_type: string;
  job_label: string;
  status: string;
}

export interface MonitorOverview {
  generated_at: string;
  server: {
    commit: string | null;
    app_env: string;
    started_at: string;
    uptime_seconds: number;
    disk: { total_bytes: number; free_bytes: number; used_pct: number | null };
    memory: { total_bytes: number; available_bytes: number; used_pct: number } | null;
    load_avg: number[] | null;
    db: { ok: boolean; latency_ms: number | null; error: string | null };
    api_keys: Record<string, boolean>;
  };
  jobs: {
    counts_24h: Record<string, number>;
    counts_7d: Record<string, number>;
    running: (MonitorJobBase & {
      progress_pct: number;
      started_at: string | null;
      elapsed_seconds: number | null;
      last_log: string | null;
      stalled: boolean;
    })[];
    recent_failures: (MonitorJobBase & {
      error_message: string | null;
      failed_subtasks: { key: string; label: string; error_message: string | null }[];
      finished_at: string | null;
      duration_seconds: number | null;
    })[];
    daily_14d: {
      date: string;
      COMPLETED: number;
      PARTIAL_SUCCESS: number;
      FAILED: number;
      CANCELLED: number;
    }[];
    avg_duration_seconds_7d: Record<string, number>;
  };
  costs: {
    today: MonitorCostBucket;
    month: MonitorCostBucket;
    by_provider_month: (MonitorCostBucket & { provider: string; label: string })[];
    top_projects_month: (MonitorCostBucket & { project_id: string; project_name: string })[];
    daily_14d: { date: string; cost_krw: number; by_provider: Record<string, number> }[];
    provider_labels: Record<string, string>;
  };
}

export interface MonitorConnectivity {
  checked_at: string;
  results: {
    key: string;
    label: string;
    url: string;
    ok: boolean;
    status_code: number | null;
    latency_ms: number;
    error: string | null;
  }[];
  history: { checked_at: string; latency_ms: Record<string, number | null> }[];
}

export interface MonitorLogsResponse {
  log_file: string;
  count: number;
  lines: string[];
}

export type QaFeedbackScope = "SLIDE" | "STAGE" | "OVERALL";
export type QaFeedbackStage =
  | "HOME"
  | "WIZARD"
  | "COLLECT"
  | "REVIEW"
  | "OVERVIEW"
  | "EXPORT";
export type QaFeedbackCategory =
  | "FACT_ERROR"
  | "COPY_TONE"
  | "LAYOUT_CHART"
  | "DATA_MISSING"
  | "UX_REQUEST"
  | "OTHER";
export type QaFeedbackStatus = "OPEN" | "REVIEWED" | "RESOLVED";

export interface QaFeedback {
  id: string;
  project_id: string | null;
  project_name: string;
  scope: QaFeedbackScope;
  stage: QaFeedbackStage;
  slide_id: string | null;
  slide_order: number | null;
  slide_type: string | null;
  section_code: string | null;
  category: QaFeedbackCategory;
  content: string;
  status: QaFeedbackStatus;
  created_at: string;
  updated_at: string;
}
