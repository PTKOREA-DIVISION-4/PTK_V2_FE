"use client";

import React from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Italic,
  Loader2,
  Minus,
  MousePointerClick,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Underline,
  Undo2,
} from "lucide-react";
import type { SlideDraft, SlideVisualAsset } from "@/lib/types";

export interface ElementStyleOverride {
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  color?: string;
  bgColor?: string;
}

export type SlideStyleMap = Record<string, ElementStyleOverride>;

export interface SelectedSlot {
  key: string;
  label: string;
  defaultFontSize: number;
}

export function getSlideStyleMap(slide?: SlideDraft | null): SlideStyleMap {
  if (!slide) return {};
  const asset = (slide.visual_assets || []).find((a) => a.asset_type === "SLIDE_STYLE");
  const raw = asset?.metadata?.styles;
  if (!raw || typeof raw !== "object") return {};
  return raw as SlideStyleMap;
}

export function withUpdatedSlideStyle(
  slide: SlideDraft,
  slotKey: string,
  nextStyle: ElementStyleOverride | null
): SlideVisualAsset[] {
  const curMap = { ...getSlideStyleMap(slide) };
  if (nextStyle === null || Object.keys(nextStyle).length === 0) {
    delete curMap[slotKey];
  } else {
    curMap[slotKey] = nextStyle;
  }

  const otherAssets = (slide.visual_assets || []).filter(
    (a) => a.asset_type !== "SLIDE_STYLE"
  );
  if (Object.keys(curMap).length === 0) {
    return otherAssets;
  }
  return [
    ...otherAssets,
    {
      asset_type: "SLIDE_STYLE",
      title: "사용자 서식 오버라이드",
      metadata: { styles: curMap },
    },
  ];
}

export function clearSlideStyles(slide: SlideDraft): SlideVisualAsset[] {
  return (slide.visual_assets || []).filter((a) => a.asset_type !== "SLIDE_STYLE");
}

const TEXT_COLOR_SWATCHES = [
  { hex: "#111111", label: "블랙" },
  { hex: "#4B5563", label: "다크그레이" },
  { hex: "#E9501F", label: "브랜드 오렌지" },
  { hex: "#0F766E", label: "틸 그린" },
  { hex: "#B91C1C", label: "딥 레드" },
  { hex: "#1D4ED8", label: "블루" },
];

const BG_COLOR_SWATCHES = [
  { hex: "", label: "없음" },
  { hex: "#FFF4EE", label: "연오렌지" },
  { hex: "#F4F4F5", label: "라이트 그레이" },
  { hex: "#ECFDF5", label: "연민트" },
  { hex: "#FEF2F2", label: "연레드" },
  { hex: "#FEF9C3", label: "연노랑" },
];

export function SlideFormatToolbar({
  slide,
  isEditMode,
  onToggleEditMode,
  selectedSlot,
  styleMap,
  onChangeStyle,
  onResetStyle,
  onAddTableRow,
  onRemoveTableRow,
  onAddBullet,
  canUndo,
  onUndo,
  saveStatus,
}: {
  slide: SlideDraft;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  selectedSlot: SelectedSlot | null;
  styleMap: SlideStyleMap;
  onChangeStyle: (slotKey: string, patch: Partial<ElementStyleOverride>) => void;
  onResetStyle: () => void;
  onAddTableRow: () => void;
  onRemoveTableRow: () => void;
  onAddBullet: () => void;
  canUndo: boolean;
  onUndo: () => void;
  saveStatus: "idle" | "saving" | "saved";
}) {
  const activeStyle: ElementStyleOverride = selectedSlot
    ? styleMap[selectedSlot.key] || {}
    : {};
  const currentFontSize =
    activeStyle.fontSize ?? selectedSlot?.defaultFontSize ?? 14;
  const hasSelection = Boolean(isEditMode && selectedSlot);
  const canEditTable = Boolean(slide.table && isEditMode);
  const canAddBullet = isEditMode && (slide.bullets?.length || 0) < 3;

  const preventBlur = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] bg-white px-4 py-1.5 text-[13.5px] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Edit mode toggle */}
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={onToggleEditMode}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[13px] font-bold transition-colors ${
            isEditMode
              ? "border-[#E9501F] bg-[#FFF4EE] text-[#E9501F]"
              : "border-[#E0E0E0] bg-[#FAFAFA] text-[#555555] hover:bg-[#F0F0F0]"
          }`}
          title="슬라이드 위 텍스트를 파워포인트처럼 클릭해 바로 수정합니다"
        >
          {isEditMode ? (
            <>
              <Pencil className="h-3 w-3" />
              편집 ON
            </>
          ) : (
            <>
              <MousePointerClick className="h-3 w-3" />
              미리보기
            </>
          )}
        </button>

        {/* Active element indicator */}
        <span className="max-w-[160px] truncate rounded border border-[#EBEBEB] bg-[#F7F7F8] px-2 py-1 text-[12.5px] font-medium text-[#555555]">
          {selectedSlot ? selectedSlot.label : "텍스트 클릭하여 선택"}
        </span>

        <div className="mx-0.5 h-4 w-px bg-[#E5E5E5]" />

        {/* Font size A- / size / A+ */}
        <div className="inline-flex items-center rounded border border-[#E5E5E5] bg-[#FAFAFA]">
          <button
            type="button"
            disabled={!hasSelection}
            onMouseDown={preventBlur}
            onClick={() =>
              selectedSlot &&
              onChangeStyle(selectedSlot.key, {
                fontSize: Math.max(10, currentFontSize - 2),
              })
            }
            className="px-1.5 py-1 font-bold text-[#333333] hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40"
            title="글자 작게"
          >
            A-
          </button>
          <span className="min-w-[34px] border-x border-[#E5E5E5] bg-white px-1.5 py-1 text-center text-[12.5px] font-semibold tabular-nums text-[#222222]">
            {selectedSlot ? `${currentFontSize}px` : "-"}
          </span>
          <button
            type="button"
            disabled={!hasSelection}
            onMouseDown={preventBlur}
            onClick={() =>
              selectedSlot &&
              onChangeStyle(selectedSlot.key, {
                fontSize: Math.min(40, currentFontSize + 2),
              })
            }
            className="px-1.5 py-1 font-bold text-[#333333] hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40"
            title="글자 크게"
          >
            A+
          </button>
        </div>

        {/* B / I / U */}
        <div className="inline-flex items-center rounded border border-[#E5E5E5] bg-[#FAFAFA]">
          <button
            type="button"
            disabled={!hasSelection}
            onMouseDown={preventBlur}
            onClick={() =>
              selectedSlot &&
              onChangeStyle(selectedSlot.key, { bold: !activeStyle.bold })
            }
            className={`p-1.5 hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40 ${
              activeStyle.bold ? "bg-[#111111] text-white hover:bg-[#222222]" : "text-[#333333]"
            }`}
            title="굵게"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onMouseDown={preventBlur}
            onClick={() =>
              selectedSlot &&
              onChangeStyle(selectedSlot.key, { italic: !activeStyle.italic })
            }
            className={`border-x border-[#E5E5E5] p-1.5 hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40 ${
              activeStyle.italic ? "bg-[#111111] text-white hover:bg-[#222222]" : "text-[#333333]"
            }`}
            title="기울임"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onMouseDown={preventBlur}
            onClick={() =>
              selectedSlot &&
              onChangeStyle(selectedSlot.key, {
                underline: !activeStyle.underline,
              })
            }
            className={`p-1.5 hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40 ${
              activeStyle.underline ? "bg-[#111111] text-white hover:bg-[#222222]" : "text-[#333333]"
            }`}
            title="밑줄"
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Alignment */}
        <div className="inline-flex items-center rounded border border-[#E5E5E5] bg-[#FAFAFA]">
          {(
            [
              ["left", AlignLeft, "왼쪽 정렬"],
              ["center", AlignCenter, "가운데 정렬"],
              ["right", AlignRight, "오른쪽 정렬"],
            ] as const
          ).map(([alignVal, Icon, title]) => (
            <button
              key={alignVal}
              type="button"
              disabled={!hasSelection}
              onMouseDown={preventBlur}
              onClick={() =>
                selectedSlot &&
                onChangeStyle(selectedSlot.key, { align: alignVal })
              }
              className={`p-1.5 hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40 ${
                activeStyle.align === alignVal
                  ? "bg-[#111111] text-white hover:bg-[#222222]"
                  : "text-[#333333]"
              } ${alignVal === "center" ? "border-x border-[#E5E5E5]" : ""}`}
              title={title}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>

        <div className="mx-0.5 h-4 w-px bg-[#E5E5E5]" />

        {/* Text color swatches */}
        <div className="flex items-center gap-1" title="글자 색상">
          <span className="text-[12px] font-semibold text-[#888888]">글자</span>
          {TEXT_COLOR_SWATCHES.map((sw) => {
            const active = activeStyle.color?.toLowerCase() === sw.hex.toLowerCase();
            return (
              <button
                key={sw.hex}
                type="button"
                disabled={!hasSelection}
                onMouseDown={preventBlur}
                onClick={() =>
                  selectedSlot && onChangeStyle(selectedSlot.key, { color: sw.hex })
                }
                style={{ backgroundColor: sw.hex }}
                className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-40 ${
                  active ? "ring-2 ring-[#E9501F] ring-offset-1" : "border-[#D4D4D4]"
                }`}
                title={`글자색: ${sw.label}`}
              />
            );
          })}
        </div>

        <div className="mx-0.5 h-4 w-px bg-[#E5E5E5]" />

        {/* Highlight / Fill swatches */}
        <div className="flex items-center gap-1" title="강조 배경색">
          <span className="text-[12px] font-semibold text-[#888888]">배경</span>
          {BG_COLOR_SWATCHES.map((sw) => {
            const active = (activeStyle.bgColor || "") === sw.hex;
            return (
              <button
                key={sw.label}
                type="button"
                disabled={!hasSelection}
                onMouseDown={preventBlur}
                onClick={() =>
                  selectedSlot &&
                  onChangeStyle(selectedSlot.key, { bgColor: sw.hex || undefined })
                }
                style={{ backgroundColor: sw.hex || "#FFFFFF" }}
                className={`relative h-4 w-4 rounded border transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-40 ${
                  active ? "ring-2 ring-[#E9501F] ring-offset-1" : "border-[#D4D4D4]"
                }`}
                title={`배경색: ${sw.label}`}
              >
                {!sw.hex && (
                  <span className="absolute inset-0 block rotate-45 border-b border-red-400/70" />
                )}
              </button>
            );
          })}
        </div>

        {/* Row & insight structure controls */}
        {(canEditTable || canAddBullet) && (
          <>
            <div className="mx-0.5 h-4 w-px bg-[#E5E5E5]" />
            {canEditTable && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={preventBlur}
                  onClick={onAddTableRow}
                  className="inline-flex items-center gap-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] px-1.5 py-1 text-[12.5px] font-semibold text-[#333333] hover:bg-[#EEEEEE]"
                  title="표에 빈 행 추가"
                >
                  <Plus className="h-3 w-3" />행
                </button>
                <button
                  type="button"
                  disabled={(slide.table?.rows.length || 0) <= 1}
                  onMouseDown={preventBlur}
                  onClick={onRemoveTableRow}
                  className="inline-flex items-center gap-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] px-1.5 py-1 text-[12.5px] font-semibold text-[#333333] hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40"
                  title="표 마지막 행 삭제"
                >
                  <Minus className="h-3 w-3" />행
                </button>
              </div>
            )}
            {canAddBullet && (
              <button
                type="button"
                onMouseDown={preventBlur}
                onClick={onAddBullet}
                className="inline-flex items-center gap-0.5 rounded border border-[#E5E5E5] bg-[#FAFAFA] px-1.5 py-1 text-[12.5px] font-semibold text-[#333333] hover:bg-[#EEEEEE]"
                title="하단 관찰된 특징 추가"
              >
                <Sparkles className="h-3 w-3 text-[#E9501F]" />
                인사이트+
              </button>
            )}
          </>
        )}
      </div>

      {/* Right actions: Reset Style, Undo, Save indicator */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onMouseDown={preventBlur}
          onClick={onResetStyle}
          className="inline-flex items-center gap-1 rounded border border-[#E5E5E5] bg-[#FAFAFA] px-2 py-1 text-[12.5px] font-semibold text-[#555555] hover:bg-[#EEEEEE]"
          title={selectedSlot ? "선택 영역 서식 초기화" : "슬라이드 서식 전체 초기화"}
        >
          <RotateCcw className="h-3 w-3" />
          서식 초기화
        </button>

        <button
          type="button"
          disabled={!canUndo}
          onMouseDown={preventBlur}
          onClick={onUndo}
          className="inline-flex items-center gap-1 rounded border border-[#E5E5E5] bg-[#FAFAFA] px-2 py-1 text-[12.5px] font-semibold text-[#333333] hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40"
          title="방금 수정 되돌리기 (Ctrl/Cmd+Z)"
        >
          <Undo2 className="h-3 w-3" />
          되돌리기
        </button>

        <span className="ml-1 inline-flex min-w-[54px] items-center justify-end gap-1 text-[12.5px] font-medium text-[#777777]">
          {saveStatus === "saving" && (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-[#E9501F]" />
              저장 중
            </>
          )}
          {saveStatus === "saved" && (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              저장됨
            </>
          )}
        </span>
      </div>
    </div>
  );
}
