"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useFactbookStore } from "@/lib/store";
import { ProjectBundle } from "@/lib/types";
import { detectSnsPlatform } from "@/lib/snsPlatform";
import { Modal } from "@/components/ui/Modal";
import { AsyncActionButton } from "@/components/ui/AsyncActionButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { useToast } from "@/components/ui/ToastProvider";

function normalizeSnsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("@")) return `https://www.instagram.com/${trimmed.slice(1)}/`;
  if (/^[A-Za-z0-9._-]+$/.test(trimmed)) return `https://www.instagram.com/${trimmed}/`;
  return `https://${trimmed}`;
}

function extractSnsHandle(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    return (parts[parts.length - 1] || u.hostname).replace(/^@/, "");
  } catch {
    return url.replace(/^@/, "");
  }
}

export function ProjectBriefModal({
  open,
  onClose,
  bundle,
}: {
  open: boolean;
  onClose: () => void;
  bundle: ProjectBundle;
}) {
  const { updateProjectBrief } = useFactbookStore();
  const { pushToast } = useToast();
  const { project } = bundle;

  const [name, setName] = useState(project.name);
  const [productCategory, setProductCategory] = useState(project.product_category || "");
  const [periodStart, setPeriodStart] = useState(project.period_start);
  const [periodEnd, setPeriodEnd] = useState(project.period_end);
  const [targetAudience, setTargetAudience] = useState(project.target_audience || "");
  const [benchmarkBrandsInput, setBenchmarkBrandsInput] = useState(
    (project.benchmark_brands || []).join(", ")
  );
  const [excludedBrandsInput, setExcludedBrandsInput] = useState(
    (project.excluded_brands || []).join(", ")
  );
  const [briefNote, setBriefNote] = useState(project.brief_note || "");
  const [snsRows, setSnsRows] = useState<
    Array<{ owner_type: "OWN" | "COMPETITOR"; brand_label: string; account_url: string }>
  >(
    project.sns_accounts.map((a) => ({
      owner_type: a.owner_type,
      brand_label: a.brand_label,
      account_url: a.account_url,
    }))
  );

  const handleSave = async () => {
    const benchmark_brands = benchmarkBrandsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const excluded_brands = excludedBrandsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const validSns = snsRows
      .filter((r) => r.brand_label.trim() && r.account_url.trim())
      .map((r) => {
        const account_url = normalizeSnsUrl(r.account_url);
        return {
          id: "",
          owner_type: r.owner_type,
          brand_label: r.brand_label.trim(),
          platform: detectSnsPlatform(account_url),
          account_url,
          handle: extractSnsHandle(account_url),
        };
      });

    await updateProjectBrief(project.id, {
      name: name.trim() || project.name,
      // 빈 문자열을 보내면 백엔드가 값을 지운다 (제품명으로 대체)
      product_category: productCategory.trim(),
      period_start: periodStart,
      period_end: periodEnd,
      target_audience: targetAudience.trim() || null,
      benchmark_brands,
      excluded_brands,
      brief_note: briefNote.trim() || null,
      sns_accounts: validSns,
    });
    pushToast({
      tone: "success",
      title: "설정이 저장되었습니다",
      description: "변경한 카테고리, 계정, 주요 고객은 재수집 시 반영됩니다",
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="요청 · 자료"
      description="기준 정보, 제품 카테고리, 타겟 연령대, 참고 브랜드, 자사·경쟁사 공식 SNS 계정을 확인하고 수정합니다."
      footer={
        <>
          <AsyncActionButton variant="secondary" onClick={onClose}>
            닫기
          </AsyncActionButton>
          <AsyncActionButton
            variant="primary"
            loadingText="저장 중..."
            onAction={handleSave}
          >
            설정 저장
          </AsyncActionButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap p-3 rounded-[8px] bg-surface border border-line">
          <StatusBadge tone="obsidian">
            단일 타겟: {project.brand_name} · {project.product_name}
          </StatusBadge>
          <StatusBadge
            tone={project.analysis_track === "REVIEW_CENTRIC" ? "indigo" : "slate"}
          >
            {project.analysis_track === "REVIEW_CENTRIC"
              ? "후기·커뮤니티 중심"
              : "시장·지표 중심"}
          </StatusBadge>
          <StatusBadge tone="slate">{project.industry_category}</StatusBadge>
        </div>

        <div>
          <label className="block text-[14px] text-ink-muted mb-1.5">
            팩트북 제목
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink focus:outline-none focus:border-ink"
          />
        </div>

        <div>
          <label
            htmlFor="brief-product-category"
            className="block text-[14px] text-ink-muted mb-1.5"
          >
            제품 카테고리
          </label>
          <input
            id="brief-product-category"
            type="text"
            value={productCategory}
            onChange={(e) => setProductCategory(e.target.value)}
            maxLength={80}
            placeholder="예: 에센스, 비빔 라면, 무선 이어폰"
            className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink focus:outline-none focus:border-ink"
          />
          <p className="mt-1.5 text-[12px] text-ink-subtle">
            장표에 &lsquo;국내 {productCategory.trim() || project.product_name} 시장&rsquo;처럼 쓰입니다. 비워 두면 제품명을 씁니다.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[14px] text-ink-muted mb-1.5">
              조사 시작일
            </label>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink tabular-nums focus:outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="block text-[14px] text-ink-muted mb-1.5">
              조사 종료일
            </label>
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink tabular-nums focus:outline-none focus:border-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[14px] text-ink-muted mb-1.5">
              핵심 타겟 연령대 (트렌드 분석용)
            </label>
            <input
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="예: 2030 여성, 2539 직장인"
              className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink focus:outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="block text-[14px] text-ink-muted mb-1.5">
              참고 브랜드 (쉼표 구분, 선택)
            </label>
            <input
              type="text"
              value={benchmarkBrandsInput}
              onChange={(e) => setBenchmarkBrandsInput(e.target.value)}
              placeholder="미입력 시 유사 카테고리 자동 선정"
              className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink focus:outline-none focus:border-ink"
            />
          </div>
        </div>

        <div>
          <label className="block text-[14px] text-ink-muted mb-1.5">
            분석에서 제외할 브랜드 (쉼표 구분, 선택)
          </label>
          <input
            type="text"
            value={excludedBrandsInput}
            onChange={(e) => setExcludedBrandsInput(e.target.value)}
            placeholder={`예: ${project.brand_name} 레드`}
            className="w-full h-10 px-3 rounded-[8px] border border-line bg-white text-[14px] text-ink focus:outline-none focus:border-ink"
          />
          <p className="mt-1 text-[13px] text-ink-subtle">
            같은 그룹의 이름이 비슷한 브랜드(예: 자사 브랜드의 계열 라인)를 적으면, 그 브랜드만 다룬 원문은 장표 생성 때 분석에서 빠집니다. 변경 내용은 다음 장표 생성 때 반영됩니다.
          </p>
        </div>

        <div>
          <label className="block text-[14px] text-ink-muted mb-1.5">
            기획자 요청 사항 (Global Brief)
          </label>
          <textarea
            rows={2}
            value={briefNote}
            onChange={(e) => setBriefNote(e.target.value)}
            className="w-full p-3 rounded-[8px] border border-line bg-white text-[14px] text-ink focus:outline-none focus:border-ink"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-[14px] text-ink-muted">
              자사·경쟁사 공식 SNS 계정 ({snsRows.length}개)
            </label>
            <button
              type="button"
              onClick={() =>
                setSnsRows((prev) => [
                  ...prev,
                  {
                    owner_type: "COMPETITOR",
                    brand_label: project.competitors[0]?.brand_name || "",
                    account_url: "",
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-surface px-2.5 py-1 text-[12px] font-semibold text-ink hover:bg-line cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              계정 추가
            </button>
          </div>
          <div className="space-y-2">
            {snsRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-[100px_120px_minmax(0,1fr)_32px] gap-2 items-center">
                <StyledSelect
                  value={row.owner_type}
                  onChange={(e) => {
                    const val = e.target.value as "OWN" | "COMPETITOR";
                    setSnsRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, owner_type: val } : r))
                    );
                  }}
                  className="h-9 text-[13px]"
                >
                  <option value="OWN">자사</option>
                  <option value="COMPETITOR">경쟁사</option>
                </StyledSelect>
                <input
                  type="text"
                  value={row.brand_label}
                  onChange={(e) =>
                    setSnsRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, brand_label: e.target.value } : r))
                    )
                  }
                  placeholder="브랜드명"
                  className="h-9 px-2.5 rounded-[8px] border border-line bg-white text-[13px] text-ink focus:outline-none focus:border-ink"
                />
                <input
                  type="text"
                  value={row.account_url}
                  onChange={(e) =>
                    setSnsRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, account_url: e.target.value } : r))
                    )
                  }
                  placeholder="URL 또는 @인스타핸들"
                  className="h-9 px-2.5 rounded-[8px] border border-line bg-white text-[13px] text-ink focus:outline-none focus:border-ink"
                />
                <button
                  type="button"
                  aria-label="SNS 계정 삭제"
                  onClick={() => setSnsRows((prev) => prev.filter((_, i) => i !== idx))}
                  className="inline-flex h-9 w-8 items-center justify-center rounded-[8px] border border-line text-ink-muted hover:text-negative cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[14px] text-ink-muted mb-1.5">
            비교 경쟁 제품 ({project.competitors.length}종)
          </label>
          <div className="flex flex-wrap gap-2">
            {project.competitors.map((c) => (
              <span
                key={c.id}
                className="px-2.5 py-1 rounded-[8px] bg-surface border border-line text-[14px] text-ink"
              >
                {c.brand_name} · {c.product_name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
