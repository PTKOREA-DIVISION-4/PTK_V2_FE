"use client";

import React from "react";
import { ExternalLink, Sparkles } from "lucide-react";

import { CREATIVE_CRITERIA, type CreativeSummary, type SnsCreativeScores } from "@/lib/types";

/** 게시물 카드 안 5기준 점수 줄 — 칸마다 마우스를 올리면 평가 근거가 보인다. */
export function CreativeScoreRow({ creative }: { creative?: SnsCreativeScores | null }) {
  if (!creative || !creative.scores) return null;
  const cells = CREATIVE_CRITERIA.map((c) => ({ ...c, cell: creative.scores[c.key] })).filter((c) => c.cell);
  if (cells.length === 0) return null;
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-5 gap-1" aria-label="크리에이티브 5기준 평가">
        {cells.map(({ key, label, short, cell }) => {
          const score = cell!.score;
          const strong = score >= 4;
          return (
            <span
              key={key}
              title={`${label} ${score}점 — ${cell!.reason || "근거 없음"}`}
              className={`flex flex-col items-center rounded-[6px] border px-1 py-0.5 leading-tight ${
                strong ? "border-emphasis-line bg-emphasis-soft text-emphasis" : "border-line bg-surface text-ink-muted"
              }`}
            >
              <span className="text-[12px]">{short}</span>
              <span className="text-[13px] font-semibold tabular-nums">{score}</span>
            </span>
          );
        })}
      </div>
      {creative.summary ? (
        <p className="line-clamp-1 text-[12px] text-ink-subtle" title={creative.summary}>
          {creative.summary}
          {creative.used_image ? "" : " (썸네일 없이 평가)"}
        </p>
      ) : null}
    </div>
  );
}

/** SNS 탭 상단 — 크리에이티브 종합(공통 패턴)과 시즌·밈 우수 사례. */
export function CreativeSummaryPanel({ summary }: { summary?: CreativeSummary | null }) {
  if (!summary || (!summary.patterns?.length && !summary.cases?.length && !summary.headcopy)) return null;
  return (
    <section className="space-y-3 rounded-[8px] border border-line bg-white px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-emphasis" />
        <h3 className="text-[15px] font-semibold text-ink">크리에이티브 5기준 종합</h3>
        <span className="text-[13px] text-ink-subtle">
          비주얼·기획·시즌·밈·참여 기준 Claude 평가 (게시물별 점수는 카드에서 확인)
        </span>
      </div>
      {summary.headcopy ? <p className="text-[15px] font-semibold text-ink">{summary.headcopy}</p> : null}
      {summary.patterns?.length ? (
        <ol className="grid gap-2 md:grid-cols-3">
          {summary.patterns.map((p, i) => (
            <li key={i} className="flex gap-1.5 rounded-[6px] bg-surface px-3 py-2 text-[14px] leading-snug text-ink">
              <span className="shrink-0 font-semibold text-emphasis">{i + 1}.</span>
              <span>{p}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {summary.cases?.length ? (
        <div className="space-y-1.5">
          <p className="text-[14px] font-semibold text-ink">시즌·문화 맥락·밈 활용 우수 사례 ({summary.cases.length})</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="py-1.5 pr-3 font-semibold">브랜드·캠페인</th>
                  <th className="py-1.5 pr-3 font-semibold">시즌·문화 맥락</th>
                  <th className="py-1.5 pr-3 font-semibold">밈·트렌드 활용</th>
                  <th className="py-1.5 pr-3 font-semibold">공개 성과</th>
                  <th className="py-1.5 pr-3 font-semibold">자사 적용</th>
                  <th className="py-1.5 font-semibold">출처</th>
                </tr>
              </thead>
              <tbody>
                {summary.cases.map((c, i) => (
                  <tr key={`${c.brand}-${i}`} className="border-b border-line align-top text-ink">
                    <td className="py-1.5 pr-3 font-semibold">
                      {c.brand} <span className="font-normal text-ink-muted">&apos;{c.campaign}&apos;</span>
                    </td>
                    <td className="py-1.5 pr-3">{c.season_context || "-"}</td>
                    <td className="py-1.5 pr-3">{c.meme_usage || "-"}</td>
                    <td className="py-1.5 pr-3 tabular-nums">{c.performance || "공개 수치 없음"}</td>
                    <td className="py-1.5 pr-3">{c.implication || "-"}</td>
                    <td className="py-1.5">
                      <a
                        href={c.source_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${c.brand} 사례 출처 열기`}
                        className="text-ink-subtle hover:text-ink"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
