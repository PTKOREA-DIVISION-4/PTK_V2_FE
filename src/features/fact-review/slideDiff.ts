import type { CommentDiffResponse, SlideDraft } from "@/lib/types";

export type DiffPreviewMode = "after" | "before";

export interface SlideDiffEntry {
  slotKey: string;
  label: string;
  beforeText: string;
  afterText: string;
  kind: "modified" | "added" | "removed";
}

export interface InlineDiffSegment {
  type: "same" | "del" | "add";
  text: string;
}

export interface ComputedSlideDiff {
  entries: SlideDiffEntry[];
  changedSlotKeys: Set<string>;
  beforeBySlot: Record<string, string>;
  afterBySlot: Record<string, string>;
}

/**
 * before_draft / after_draft 전체 필드를 비교해 실제 변경된 슬롯 목록을 뽑아낸다.
 */
export function computeSlideDiff(diff: CommentDiffResponse): ComputedSlideDiff {
  const entries: SlideDiffEntry[] = [];
  const changedSlotKeys = new Set<string>();
  const beforeBySlot: Record<string, string> = {};
  const afterBySlot: Record<string, string> = {};

  const beforeDraft = diff?.before_draft;
  const afterDraft = diff?.after_draft;
  if (!beforeDraft || !afterDraft) {
    return { entries, changedSlotKeys, beforeBySlot, afterBySlot };
  }

  const pushEntry = (
    slotKey: string,
    label: string,
    beforeRaw: string | undefined | null,
    afterRaw: string | undefined | null
  ) => {
    const beforeText = (beforeRaw ?? "").trim();
    const afterText = (afterRaw ?? "").trim();
    if (beforeText === afterText) return;
    const kind: SlideDiffEntry["kind"] = !beforeText
      ? "added"
      : !afterText
        ? "removed"
        : "modified";
    entries.push({ slotKey, label, beforeText, afterText, kind });
    changedSlotKeys.add(slotKey);
    beforeBySlot[slotKey] = beforeText;
    afterBySlot[slotKey] = afterText;
  };

  pushEntry(
    "headcopy",
    "메인 헤드카피",
    beforeDraft.headcopy,
    afterDraft.headcopy
  );

  const beforeBullets = beforeDraft.bullets ?? [];
  const afterBullets = afterDraft.bullets ?? [];
  const maxBullets = Math.max(beforeBullets.length, afterBullets.length);
  for (let i = 0; i < maxBullets; i += 1) {
    pushEntry(
      `bullet.${i}.claim`,
      `인사이트 ${i + 1}`,
      beforeBullets[i]?.claim,
      afterBullets[i]?.claim
    );
  }

  const beforeAsIs = beforeDraft.as_is_to_be;
  const afterAsIs = afterDraft.as_is_to_be;
  if (beforeAsIs || afterAsIs) {
    const groups: {
      prefix: string;
      title: string;
      beforeList: string[];
      afterList: string[];
    }[] = [
      {
        prefix: "as_is",
        title: "AS-IS 현황",
        beforeList: beforeAsIs?.as_is_points ?? [],
        afterList: afterAsIs?.as_is_points ?? [],
      },
      {
        prefix: "key_issue",
        title: "핵심 문제",
        beforeList: beforeAsIs?.key_issues ?? [],
        afterList: afterAsIs?.key_issues ?? [],
      },
      {
        prefix: "to_be",
        title: "TO-BE 전략",
        beforeList: beforeAsIs?.to_be_directions ?? [],
        afterList: afterAsIs?.to_be_directions ?? [],
      },
    ];
    for (const g of groups) {
      const len = Math.max(g.beforeList.length, g.afterList.length);
      for (let i = 0; i < len; i += 1) {
        pushEntry(
          `${g.prefix}.${i}`,
          `${g.title} ${i + 1}`,
          g.beforeList[i],
          g.afterList[i]
        );
      }
    }
  }

  return { entries, changedSlotKeys, beforeBySlot, afterBySlot };
}

/**
 * 공백을 보존한 토큰 단위 LCS diff를 계산해 git diff처럼 인라인 변경을 표시한다.
 */
export function computeInlineWordDiff(
  before: string,
  after: string
): InlineDiffSegment[] {
  if (before === after) {
    return before ? [{ type: "same", text: before }] : [];
  }
  if (!before) return after ? [{ type: "add", text: after }] : [];
  if (!after) return [{ type: "del", text: before }];

  const aTokens = before.split(/(\s+)/).filter(Boolean);
  const bTokens = after.split(/(\s+)/).filter(Boolean);

  // 너무 긴 문자열은 O(N*M) 비용을 막기 위해 통째 비교로 폴백한다
  if (aTokens.length * bTokens.length > 4000) {
    return [
      { type: "del", text: before },
      { type: "add", text: after },
    ];
  }

  const n = aTokens.length;
  const m = bTokens.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array<number>(m + 1).fill(0)
  );

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (aTokens[i] === bTokens[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: InlineDiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (aTokens[i] === bTokens[j]) {
      raw.push({ type: "same", text: aTokens[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "del", text: aTokens[i] });
      i += 1;
    } else {
      raw.push({ type: "add", text: bTokens[j] });
      j += 1;
    }
  }
  while (i < n) {
    raw.push({ type: "del", text: aTokens[i] });
    i += 1;
  }
  while (j < m) {
    raw.push({ type: "add", text: bTokens[j] });
    j += 1;
  }

  // 같은 타입의 연속 토큰을 합쳐 DOM 노드를 줄인다
  const merged: InlineDiffSegment[] = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

/**
 * 미리보기 모드(diff/after/before)에 맞춰 캔버스에 표시할 임시 SlideDraft를 만든다.
 */
export function buildPreviewSlide(
  slide: SlideDraft,
  diff: CommentDiffResponse,
  mode: DiffPreviewMode
): SlideDraft {
  const payload = mode === "before" ? diff?.before_draft : diff?.after_draft;
  if (!payload) return slide;
  return {
    ...slide,
    headcopy: payload.headcopy ?? slide.headcopy,
    bullets: payload.bullets ?? slide.bullets,
    as_is_to_be:
      payload.as_is_to_be !== undefined ? payload.as_is_to_be : slide.as_is_to_be,
  };
}
