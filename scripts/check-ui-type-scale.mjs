// 앱 UI 최소 글자 크기 검사 (npm run build 전에 자동 실행)
// - 화면 UI(슬라이드 무대 밖)는 12px 미만 글자를 쓰지 않는다.
// - 슬라이드 무대(1280x720 고정 캔버스, 축소 표시)와 차트는 PPTX 비율을 따르므로 제외한다.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const MIN_PX = 12;
const ROOT = new URL("../src", import.meta.url).pathname;
const SLIDE_STAGE_FILES = new Set([
  "features/fact-review/SlideCanvas.tsx",
  "components/visuals/FactbookCharts.tsx",
]);

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith(".tsx") ? [full] : [];
  });

const PX_RE = /(?<![\w-])text-\[(\d+(?:\.\d+)?)px\]/g;
const NAMED_RE = /(?<![\w-])text-(2xs|xs)(?![\w-])/g;

const problems = [];
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file);
  if (SLIDE_STAGE_FILES.has(rel)) continue;
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const m of line.matchAll(PX_RE)) {
        if (Number(m[1]) < MIN_PX) problems.push(`src/${rel}:${i + 1}  ${m[0]}`);
      }
      for (const m of line.matchAll(NAMED_RE)) problems.push(`src/${rel}:${i + 1}  ${m[0]}`);
    });
}

if (problems.length) {
  console.error(`UI 글자 크기 최소 ${MIN_PX}px 미만(또는 text-xs)이 있습니다. 화면이 너무 작아지지 않게 키워 주세요:`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`UI 글자 크기 검사 통과 (최소 ${MIN_PX}px)`);
