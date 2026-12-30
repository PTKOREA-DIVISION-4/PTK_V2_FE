"use client";

import React from "react";
import { ExternalLink, PlayCircle, Trophy } from "lucide-react";

import { resolveMediaUrl } from "@/lib/api";
import { AWARD_CASE_ITEMS, AWARD_NO_PUBLIC_DATA, type AwardCase } from "@/lib/types";

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** 광고제 수상작 Case Study 한 건 — 11개 항목(항목별 출처)과 참고 이미지·케이스 필름. */
function AwardCaseCard({ projectId, item }: { projectId: string; item: AwardCase }) {
  const images = (item.images ?? [])
    .map((img) => ({ ...img, url: resolveMediaUrl(projectId, img.local_path) }))
    .filter((img): img is typeof img & { url: string } => Boolean(img.url))
    .slice(0, 2);
  const confirmed = AWARD_CASE_ITEMS.filter((it) => item.items[it.key]?.source_url).length;

  return (
    <section className="space-y-3 rounded-[8px] border border-line bg-white px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums text-[13px] font-semibold text-ink-subtle">#{item.rank_order}</span>
            <h3 className="text-[16px] font-semibold text-ink">
              {item.brand} <span className="font-normal text-ink-muted">&apos;{item.campaign}&apos;</span>
            </h3>
          </div>
          {item.award ? (
            <p className="flex items-center gap-1.5 text-[13px] text-ink-muted">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-emphasis" />
              <span>{item.award}</span>
            </p>
          ) : null}
          {item.headline ? <p className="text-[15px] font-semibold text-ink">{item.headline}</p> : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-[13px] tabular-nums text-ink-subtle">
            출처 확인 {confirmed} / {AWARD_CASE_ITEMS.length}개 항목
          </span>
          {item.case_film_url ? (
            <a
              href={item.case_film_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-emphasis hover:underline"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              케이스 필름
            </a>
          ) : null}
        </div>
      </div>

      <div className={`grid gap-4 ${images.length ? "lg:grid-cols-[minmax(0,1fr)_240px]" : ""}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <tbody>
              {AWARD_CASE_ITEMS.map((it) => {
                const entry = item.items[it.key];
                const text = entry?.text || AWARD_NO_PUBLIC_DATA;
                const missing = !entry?.source_url || text === AWARD_NO_PUBLIC_DATA;
                return (
                  <tr key={it.key} className="border-b border-line align-top">
                    <th className="w-[168px] py-1.5 pr-3 font-semibold text-ink" title={it.desc}>
                      {it.label}
                    </th>
                    <td className={`py-1.5 pr-3 leading-snug ${missing ? "text-ink-subtle" : "text-ink"}`}>{text}</td>
                    <td className="w-[28px] py-1.5">
                      {entry?.source_url ? (
                        <a
                          href={entry.source_url}
                          target="_blank"
                          rel="noreferrer"
                          title={domainOf(entry.source_url)}
                          aria-label={`${it.label} 출처 열기`}
                          className="text-ink-subtle hover:text-ink"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {images.length ? (
          <div className="flex flex-col gap-3">
            {images.map((img, i) => (
              <figure key={i} className="space-y-1">
                <div className="aspect-video overflow-hidden rounded-[6px] border border-line bg-surface">
                  <img src={img.url} alt={img.caption || `${item.brand} 참고 이미지`} className="h-full w-full object-cover" />
                </div>
                <figcaption className="truncate text-[12px] text-ink-muted">{img.caption}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** 자료 수집 화면 — 광고제 수상작·우수 캠페인 Case Study 목록. */
export function AwardCasesPanel({ projectId, cases }: { projectId: string; cases?: AwardCase[] }) {
  if (!cases?.length) {
    return (
      <div className="rounded-[8px] border border-dashed border-line bg-white py-14 text-center text-[14px] text-ink-subtle">
        아직 수집된 광고제 수상작 Case Study 가 없습니다. 자료 수집을 실행하면 업종 관련 수상 캠페인을 최대 4건 분석합니다.
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-[14px] text-ink-subtle">
        글로벌·효과·국내 광고제 수상작을 AI 웹 검색으로 찾아 11개 항목으로 정리했습니다. 출처를 확인하지 못한 항목은
        &quot;{AWARD_NO_PUBLIC_DATA}&quot;으로 표시하며, 항목명에 마우스를 올리면 설명이 보입니다.
      </p>
      {cases.map((c) => (
        <AwardCaseCard key={`${c.rank_order}-${c.brand}`} projectId={projectId} item={c} />
      ))}
    </div>
  );
}
