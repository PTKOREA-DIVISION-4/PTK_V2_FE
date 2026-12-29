import type { EvidenceGroup, SlideDraft, SourceItemDetail } from "@/lib/types";

export const ELEMENT_LABELS: Record<string, string> = {
  CHART: "차트",
  TABLE: "표",
  BULLETS: "핵심 발견",
};

export function elementLabel(element: string): string {
  return ELEMENT_LABELS[element] ?? element;
}

export function dataTypeLabel(group: EvidenceGroup): string {
  if (group.data_type === "QUANT") return "정량";
  return group.ai_written ? "정성 (AI 요약)" : "정성";
}

/** 수집 원문 하나가 어느 장표의 어느 요소에 쓰였는지 */
export interface SourceUsage {
  slideId: string;
  slideOrder: number;
  element: string;
  /** DIRECT: 요소에 직접 쓰임 · REFERENCE: AI 가 참고만 함 */
  role: "DIRECT" | "REFERENCE";
}

/** 원문 id → 활용 장표 목록. 같은 장표·요소·역할은 한 번만 센다 */
export function buildSourceUsageIndex(
  slides: SlideDraft[]
): Map<string, SourceUsage[]> {
  const index = new Map<string, SourceUsage[]>();
  const seen = new Set<string>();
  const add = (id: string, usage: SourceUsage) => {
    const key = `${id}|${usage.slideId}|${usage.element}|${usage.role}`;
    if (seen.has(key)) return;
    seen.add(key);
    const list = index.get(id) ?? [];
    list.push(usage);
    index.set(id, list);
  };
  const ordered = [...slides].sort((a, b) => a.slide_order - b.slide_order);
  for (const slide of ordered) {
    for (const group of slide.evidence_map ?? []) {
      const base = {
        slideId: slide.id,
        slideOrder: slide.slide_order,
        element: group.element,
      };
      for (const id of group.source_ids) add(id, { ...base, role: "DIRECT" });
      for (const id of group.reference_source_ids) {
        add(id, { ...base, role: "REFERENCE" });
      }
    }
  }
  return index;
}

export function formatSourceUsage(usages: SourceUsage[], max = 3): string {
  const parts = usages
    .slice(0, max)
    .map(
      (u) =>
        `${u.slideOrder}p ${elementLabel(u.element)}${u.role === "REFERENCE" ? " (AI 참고)" : ""}`
    );
  const rest = usages.length - max;
  return rest > 0 ? `${parts.join(", ")} 외 ${rest}곳` : parts.join(", ");
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
}

/**
 * evidence_map 이 없는 이전 장표용: 불릿의 출처 URL 과 같은 URL 을 가진 원문을 찾는다.
 * (불릿 fact_id 는 팩트 id 라 원문 id 와 비교하면 안 된다)
 */
export function sourcesCitedByBullets(
  slide: SlideDraft,
  sources: SourceItemDetail[]
): SourceItemDetail[] {
  const urls = new Set(
    slide.bullets
      .map((b) => b.source_url)
      .filter((u): u is string => Boolean(u))
      .map(normalizeUrl)
  );
  if (urls.size === 0) return [];
  return sources.filter(
    (s) => s.source_url && urls.has(normalizeUrl(s.source_url))
  );
}
