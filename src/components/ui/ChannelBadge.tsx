"use client";

import React from "react";
import { BarChart3, Facebook, Globe, MessagesSquare, Music2, Newspaper, Twitter } from "lucide-react";

export type ChannelKey =
  | "instagram"
  | "youtube"
  | "tiktok"
  | "x"
  | "facebook"
  | "reddit"
  | "naver_blog"
  | "naver_cafe"
  | "naver_datalab"
  | "dcinside"
  | "fmkorea"
  | "theqoo"
  | "clien"
  | "news_press"
  | "perplexity_research"
  | "kosis_stats"
  | "naver_kin"
  | "web_blog"
  | "web_community"
  | "web_document"
  | "official";

interface ChannelMeta {
  key: ChannelKey;
  label: string;
  bg: string;
  border: string;
  text: string;
  iconSrc?: string;
}

export const CHANNEL_META: Record<ChannelKey, ChannelMeta> = {
  instagram: {
    key: "instagram",
    label: "Instagram",
    bg: "#FDF2F8",
    border: "#FBCFE8",
    text: "#9D174D",
    iconSrc: "/icons/channels/instagram.png",
  },
  youtube: {
    key: "youtube",
    label: "YouTube",
    bg: "#FEF2F2",
    border: "#FECACA",
    text: "#B91C1C",
    iconSrc: "/icons/channels/youtube.png",
  },
  // 글로벌 채널: 브랜드 색 대신 중립색 + Lucide 아이콘 (색 10가지 규칙)
  tiktok: {
    key: "tiktok",
    label: "틱톡",
    bg: "#F5F5F5",
    border: "#D4D4D4",
    text: "#111111",
  },
  x: {
    key: "x",
    label: "X",
    bg: "#F5F5F5",
    border: "#D4D4D4",
    text: "#111111",
  },
  facebook: {
    key: "facebook",
    label: "페이스북",
    bg: "#F5F5F5",
    border: "#D4D4D4",
    text: "#111111",
  },
  reddit: {
    key: "reddit",
    label: "레딧",
    bg: "#F5F5F5",
    border: "#D4D4D4",
    text: "#111111",
  },
  naver_blog: {
    key: "naver_blog",
    label: "네이버 블로그",
    bg: "#ECFDF5",
    border: "#A7F3D0",
    text: "#047857",
    iconSrc: "/icons/channels/naver_blog.png",
  },
  naver_cafe: {
    key: "naver_cafe",
    label: "네이버 카페",
    bg: "#F0FDF4",
    border: "#BBF7D0",
    text: "#15803D",
    iconSrc: "/icons/channels/naver_cafe.png",
  },
  naver_datalab: {
    key: "naver_datalab",
    label: "데이터랩",
    bg: "#ECFDF5",
    border: "#A7F3D0",
    text: "#065F46",
    iconSrc: "/icons/channels/naver_datalab.png",
  },
  dcinside: {
    key: "dcinside",
    label: "디시인사이드",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1D4ED8",
    iconSrc: "/icons/channels/dcinside.png",
  },
  fmkorea: {
    key: "fmkorea",
    label: "에펨코리아",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1E40AF",
    iconSrc: "/icons/channels/fmkorea.png",
  },
  theqoo: {
    key: "theqoo",
    label: "더쿠",
    bg: "#F5F3FF",
    border: "#DDD6FE",
    text: "#6D28D9",
    iconSrc: "/icons/channels/theqoo.png",
  },
  clien: {
    key: "clien",
    label: "클리앙",
    bg: "#F0FDFA",
    border: "#99F6E4",
    text: "#0F766E",
    iconSrc: "/icons/channels/clien.png",
  },
  news_press: {
    key: "news_press",
    label: "언론 보도",
    bg: "#F5F5F5",
    border: "#D4D4D4",
    text: "#111111",
  },
  perplexity_research: {
    key: "perplexity_research",
    label: "리서치",
    bg: "#ECFEFF",
    border: "#A5F3FC",
    text: "#0E7490",
    iconSrc: "/icons/channels/perplexity_research.png",
  },
  kosis_stats: {
    key: "kosis_stats",
    label: "통계청 KOSIS",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1E3A8A",
  },
  naver_kin: {
    key: "naver_kin",
    label: "네이버 지식iN",
    bg: "#ECFDF5",
    border: "#A7F3D0",
    text: "#047857",
  },
  web_blog: {
    key: "web_blog",
    label: "블로그",
    bg: "#FFFBEB",
    border: "#FDE68A",
    text: "#B45309",
  },
  web_community: {
    key: "web_community",
    label: "해외·SNS 커뮤니티",
    bg: "#F1F5F9",
    border: "#CBD5E1",
    text: "#334155",
  },
  web_document: {
    key: "web_document",
    label: "웹 문서",
    bg: "#F8FAFC",
    border: "#E2E8F0",
    text: "#475569",
  },
  official: {
    key: "official",
    label: "공식 채널",
    bg: "#FFF3EE",
    border: "#F9C8B8",
    text: "#C2410C",
  },
};

/** 채널 키·한글 채널 이름 → 배지 키. 모르는 값은 "웹 문서" (공식 채널로 가정하지 않는다). */
export function normalizeChannelKey(raw?: string | null): ChannelKey {
  const v = (raw ?? "").trim().toLowerCase();
  if (v.includes("kosis") || v.includes("통계청")) return "kosis_stats";
  if (v.includes("insta") || v === "ig" || v.includes("인스타")) return "instagram";
  if (v.includes("youtube") || v === "yt" || v.includes("shorts") || v.includes("유튜브") || v.includes("쇼츠")) return "youtube";
  if (v.includes("tiktok") || v.includes("틱톡")) return "tiktok";
  if (v === "x" || v.startsWith("x_") || v.includes("twitter") || v.includes("트위터")) return "x";
  if (v.includes("facebook") || v.includes("페이스북")) return "facebook";
  if (v.includes("reddit") || v.includes("레딧")) return "reddit";
  if (v.includes("naver_kin") || v.includes("지식in") || v.includes("kin.naver")) return "naver_kin";
  if (v.includes("naver_blog") || v.includes("네이버 블로그") || v.includes("blog.naver")) return "naver_blog";
  if (v.includes("blog") || v.includes("블로그") || v.includes("tistory") || v.includes("brunch") || v.includes("velog")) return "web_blog";
  if (v.includes("cafe") || v.includes("카페")) return "naver_cafe";
  if (v.includes("datalab") || v.includes("데이터랩") || v === "naver") return "naver_datalab";
  if (v.includes("dcinside") || v.includes("디시")) return "dcinside";
  if (v.includes("fmkorea") || v.includes("에펨")) return "fmkorea";
  if (v.includes("theqoo") || v.includes("더쿠")) return "theqoo";
  if (v.includes("clien") || v.includes("클리앙")) return "clien";
  if (v.includes("news") || v.includes("press") || v.includes("언론") || v.includes("보도")) return "news_press";
  if (v.includes("perplexity") || v.includes("research") || v.includes("리서치")) return "perplexity_research";
  if (v.includes("web_community") || v.includes("커뮤니티")) return "web_community";
  if (v === "official" || v.includes("공식")) return "official";
  return "web_document";
}

/** 내부 채널 키(naver_blog 등)면 한글 이름으로, 이미 사람이 읽는 이름이면 그대로. */
export function channelDisplayName(raw?: string | null): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  return /^[a-z0-9_]+$/.test(v) ? CHANNEL_META[normalizeChannelKey(v)].label : v;
}

export function ChannelGlyph({ channelKey, size = 16 }: { channelKey: ChannelKey; size?: number }) {
  const meta = CHANNEL_META[channelKey];
  if (meta.iconSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={meta.iconSrc}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-[8px] object-contain"
      />
    );
  }
  if (channelKey === "kosis_stats") {
    return <BarChart3 style={{ width: size, height: size }} className="shrink-0 text-[#1E3A8A]" aria-hidden="true" />;
  }
  const GlobalIcon = { tiktok: Music2, x: Twitter, facebook: Facebook, reddit: MessagesSquare }[
    channelKey as "tiktok" | "x" | "facebook" | "reddit"
  ];
  if (GlobalIcon) {
    return <GlobalIcon style={{ width: size, height: size }} className="shrink-0 text-[#111111]" aria-hidden="true" />;
  }
  if (channelKey === "news_press") {
    return <Newspaper style={{ width: size, height: size }} className="shrink-0 text-[#111111]" aria-hidden="true" />;
  }
  return (
    <Globe
      style={{ width: size, height: size, color: channelKey === "official" ? "#E9501F" : meta.text }}
      className="shrink-0"
      aria-hidden="true"
    />
  );
}

export function ChannelBadge({
  channel,
  labelOverride,
  compact = false,
}: {
  channel?: string | null;
  labelOverride?: string;
  compact?: boolean;
}) {
  const key = normalizeChannelKey(channel);
  const meta = CHANNEL_META[key];
  const displayLabel = labelOverride ?? meta.label;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2 py-1 text-[14px] font-semibold leading-none"
      style={{
        backgroundColor: meta.bg,
        borderColor: meta.border,
        color: meta.text,
      }}
      title={displayLabel}
    >
      <ChannelGlyph channelKey={key} size={compact ? 14 : 16} />
      <span className="whitespace-nowrap">{displayLabel}</span>
    </span>
  );
}
