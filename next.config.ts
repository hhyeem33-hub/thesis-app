import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // 구글 로그인·파일 선택 창이 우리 화면과 주고받을 수 있게 (팝업은 허용, 그 밖의 창 접근은 막음)
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }] }];
  },
  partialPrefetching: true,
  // 온라인 HWPX 만들기(lib/hwpx-js.ts)가 읽는 외대 양식 파일을 함수와 같이 올린다
  outputFileTracingIncludes: {
    "/api/hwpx/export": ["./.claude/skills/hufs-thesis-hwpx/assets/template.hwpx"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
