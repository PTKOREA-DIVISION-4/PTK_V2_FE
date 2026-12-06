import type { NextConfig } from "next";

// 백엔드 주소는 서버 전용 환경변수로만 받는다 (NEXT_PUBLIC_ 금지: 번들에 박혀 브라우저에 노출됨).
// 브라우저는 같은 도메인의 /api/v1/*, /media/* 만 호출하고, Next 가 아래 rewrites 로 백엔드에 전달한다.
const apiTarget = (process.env.API_PROXY_TARGET || "").replace(/\/$/, "");

if (!apiTarget && process.env.VERCEL_ENV) {
  // Vercel 배포에서 값이 빠지면 빌드를 멈춰, 깨진 화면이 배포되는 걸 막는다 (이전 배포가 유지됨)
  throw new Error("API_PROXY_TARGET 환경변수가 없습니다 (Vercel Settings → Environment Variables).");
}

const target = apiTarget || "http://127.0.0.1:8001";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${target}/api/v1/:path*` },
      { source: "/media/:path*", destination: `${target}/media/:path*` },
      { source: "/health", destination: `${target}/health` },
    ];
  },
};

export default nextConfig;
