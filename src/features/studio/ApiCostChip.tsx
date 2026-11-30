"use client";

import React, { useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { factbookApi } from "@/lib/api";
import type { ApiCostBucket, ProjectApiCostResponse } from "@/lib/types";

const BASIS_LABEL: Record<string, string> = {
  REPORTED: "API 청구액",
  PRICE_TABLE: "사용량 × 공시 단가",
  FREE: "무료",
  UNKNOWN: "금액 확인 못 함",
};

export function formatKrw(value: number): string {
  if (value > 0 && value < 1) return "₩1 미만";
  return `₩${Math.round(value).toLocaleString("ko-KR")}`;
}

function amount(b: ApiCostBucket): string {
  return b.calls > 0 && b.unknown_calls === b.calls ? "확인 못 함" : formatKrw(b.cost_krw);
}

/** 팩트북 헤더의 API 비용 표시. refreshKey 가 바뀌면(수집·장표 생성 종료 등) 다시 불러온다. */
export function ApiCostChip({ projectId, refreshKey }: { projectId: string; refreshKey: string }) {
  const [data, setData] = useState<ProjectApiCostResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    factbookApi
      .getProjectApiCosts(projectId)
      .then((res) => {
        if (!alive) return;
        setData(res);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [projectId, refreshKey]);

  const label = failed
    ? "확인 못 함"
    : !data
      ? "…"
      : !data.has_records
        ? "기록 없음"
        : amount(data.total);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[#E5E5E5] bg-white px-2 text-[13px] text-[#4A4A4A] hover:border-[#111111] hover:text-[#111111] cursor-pointer"
        title="이 팩트북에 쓴 외부 API 비용"
      >
        <Receipt className="h-3.5 w-3.5" />
        <span>API 비용</span>
        <span className="font-semibold tabular-nums text-[#111111]">{label}</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="API 비용"
        description="이 팩트북을 만드는 동안 실제로 호출한 외부 API 비용입니다. 원화는 호출 당시 환율로 환산했습니다."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-5 text-[14px] text-[#4A4A4A]">
          {failed && <p>비용 정보를 불러오지 못했습니다.</p>}
          {data && !data.has_records && (
            <p>
              기록된 호출이 없습니다. 비용 기록 기능을 넣기 전에 수집·생성한 팩트북은 당시 비용을
              확인할 수 없습니다.
            </p>
          )}
          {data && data.has_records && (
            <>
              <div className="flex items-end justify-between border-b border-[#E5E5E5] pb-3">
                <div>
                  <p className="text-[13px] text-[#8C8C8C]">합계 · 호출 {data.total.calls.toLocaleString("ko-KR")}건</p>
                  <p className="mt-0.5 text-[26px] font-bold tabular-nums text-[#111111]">{amount(data.total)}</p>
                </div>
                <p className="text-right text-[13px] tabular-nums text-[#8C8C8C]">
                  ${data.total.cost_usd.toFixed(4)}
                  {data.fx_rate_min && data.fx_rate_max && (
                    <>
                      <br />
                      환율 ₩{data.fx_rate_min.toLocaleString("ko-KR")}
                      {data.fx_rate_max !== data.fx_rate_min && ` ~ ₩${data.fx_rate_max.toLocaleString("ko-KR")}`}
                      /$
                    </>
                  )}
                </p>
              </div>

              <section>
                <h4 className="mb-2 text-[14px] font-semibold text-[#111111]">API별</h4>
                <ul className="divide-y divide-[#F0F0F0]">
                  {data.by_provider.map((p) => (
                    <li key={p.provider} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#111111]">{p.label}</p>
                        <p className="text-[12px] text-[#8C8C8C]">
                          {p.calls.toLocaleString("ko-KR")}건 · {p.basis.map((b) => BASIS_LABEL[b] ?? b).join(", ")}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-[#111111]">{amount(p)}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h4 className="mb-2 text-[14px] font-semibold text-[#111111]">단계별</h4>
                <ul className="divide-y divide-[#F0F0F0]">
                  {data.by_stage.map((s) => (
                    <li key={s.stage} className="flex items-center justify-between py-2">
                      <span>
                        {s.stage} <span className="text-[12px] text-[#8C8C8C]">{s.calls}건</span>
                      </span>
                      <span className="font-semibold tabular-nums text-[#111111]">{amount(s)}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {data.total.unknown_calls > 0 && (
                <p className="rounded-[8px] bg-[#FFF8F5] px-3 py-2 text-[13px] text-[#4A4A4A]">
                  {data.total.unknown_calls}건은 금액을 확인하지 못해 합계에서 뺐습니다 (응답에 청구액이 없거나 환율을 받지 못함).
                </p>
              )}
              <p className="text-[12px] leading-[18px] text-[#8C8C8C]">
                Perplexity·Apify 는 API 가 알려준 청구액, Claude 는 토큰 사용량 × 공시 단가, ScrapeCreators 는 사용 크레딧 × 구매
                플랜 단가로 계산합니다. 같은 요청을 캐시로 다시 쓴 경우는 비용이 없어 넣지 않습니다.
              </p>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
