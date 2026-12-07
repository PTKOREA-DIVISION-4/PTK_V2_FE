"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import { ChannelBadge, channelDisplayName } from "@/components/ui/ChannelBadge";
import {
  InlineMarkdown,
  MarkdownDocument,
} from "@/components/ui/MarkdownContent";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { SECTION_LABELS, type SourceItemDetail } from "@/lib/types";

export function SourceViewerDrawer({
  source,
  onClose,
  footer,
}: {
  source: SourceItemDetail | null;
  onClose: () => void;
  footer?: React.ReactNode;
}) {
  return (
    <SlideOverDrawer
      open={Boolean(source)}
      onClose={onClose}
      title={source?.title ?? ""}
      subtitle={
        source
          ? `${SECTION_LABELS[source.section_code]} · ${channelDisplayName(source.channel)} (${source.provider})`
          : undefined
      }
      footer={footer}
    >
      {source && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-line bg-surface px-3.5 py-2.5 text-[14px] text-ink-muted">
            <div className="flex flex-wrap items-center gap-2">
              <ChannelBadge channel={source.channel || source.provider} compact />
              <span>
                수집일:{" "}
                <strong className="text-ink">
                  {source.published_at ?? "-"}
                </strong>
              </span>
            </div>
            {source.source_url && (
              <a
                href={source.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-ink hover:underline"
              >
                원문 URL 열기
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {(() => {
            const gallery = (source.media_assets ?? [])
              .map((m) => ({
                id: m.id,
                url: m.image_url || m.original_url || null,
                caption: m.caption || source.title,
              }))
              .filter((m): m is { id: string; url: string; caption: string } => Boolean(m.url));
            if (gallery.length === 0 && source.thumbnail_url) {
              gallery.push({ id: `${source.id}-thumb`, url: source.thumbnail_url, caption: source.title });
            }
            if (gallery.length === 0) return null;
            return (
              <div className="space-y-2">
                <p className="text-[14px] font-semibold text-ink">
                  원문 수집 이미지 ({gallery.length}건)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {gallery.map((img) => (
                    <a
                      key={img.id}
                      href={img.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group block overflow-hidden rounded-[8px] border border-line bg-surface"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-surface">
                        <img
                          src={img.url}
                          alt={img.caption}
                          className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                        />
                      </div>
                      <p className="truncate border-t border-line bg-white px-2.5 py-1.5 text-[12px] text-ink-muted">
                        {img.caption}
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            );
          })()}

          {source.evidence_quote && (
            <div className="rounded-[8px] border border-line bg-surface p-3.5">
              <p className="text-[14px] font-semibold text-ink">
                장표 인용 핵심 문장
              </p>
              <div className="mt-1 text-[14px] leading-relaxed text-ink">
                “<InlineMarkdown text={source.evidence_quote} />”
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[14px] text-ink-subtle">
              원문 전체 텍스트 (근거 스팬 하이라이트)
            </p>
            <div className="rounded-[8px] border border-line bg-white p-4">
              {source.content ? (
                <MarkdownDocument
                  content={source.content}
                  highlightQuotes={[
                    ...(source.highlight_spans ?? [])
                      .map((s) => s.quote)
                      .filter(Boolean),
                    ...(source.evidence_quote ? [source.evidence_quote] : []),
                  ]}
                />
              ) : (
                <span className="text-[14px] text-ink-subtle">
                  원문 전문을 불러오는 중입니다...
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </SlideOverDrawer>
  );
}
