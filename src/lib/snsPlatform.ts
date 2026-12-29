import type { SnsPlatform } from "@/lib/types";

/** 장표·화면에 보이는 플랫폼 이름 */
export const SNS_PLATFORM_LABELS: Record<SnsPlatform, string> = {
  INSTAGRAM: "인스타그램",
  YOUTUBE: "유튜브",
  TIKTOK: "틱톡",
  X: "X",
  FACEBOOK: "페이스북",
  OTHER: "수집 미지원",
};

/** 계정 URL → 플랫폼. BE detect_sns_platform 과 같은 기준 (비슷한 도메인은 잡지 않는다) */
export function detectSnsPlatform(url: string): SnsPlatform {
  let host = "";
  try {
    host = new URL(url.includes("://") ? url : `https://${url}`).hostname.toLowerCase();
  } catch {
    return "OTHER";
  }
  if (host.includes("instagram.com")) return "INSTAGRAM";
  if (host.includes("youtube.com") || host.includes("youtu.be")) return "YOUTUBE";
  if (host.includes("tiktok.com")) return "TIKTOK";
  const bare = host.replace(/^(www\.|mobile\.|m\.)/, "");
  if (bare === "x.com" || bare === "twitter.com") return "X";
  if (bare === "facebook.com" || bare === "fb.com" || bare.endsWith(".facebook.com")) return "FACEBOOK";
  return "OTHER";
}
