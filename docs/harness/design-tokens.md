# 디자인 토큰 & 시각 규격 — PTK_V2_FE (Division 4)

> 범위: **FE 전용**. 태그는 `README.md` 참고. 근거 파일: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/visuals/FactbookCharts.tsx`.

## 1. 브랜드 헤더 [U 2026-11-27]

- 상단 내비게이션 좌측 브랜드 영역에는 **아이콘 박스 없이 텍스트 `Division 4` 만** 표시한다.

## 2. 컬러 팔레트 (`src/app/globals.css`) [U 2026-11-27 · U 2026-12-04]

**색은 아래 10가지만 쓴다.** 새 색(초록·파랑·호박색·다른 회색 단계·투명도 변형)을 추가하지 않는다.

| 토큰 / CSS 변수 | 값 | 용도 |
|---|---|---|
| `--panel` | `#ffffff` | 페이지·카드 배경 |
| `--subtle` / `--bg` / `--field` | `#fafafa` | 보조 면·스튜디오 외곽·입력 필드 (모두 같은 값) |
| `--line` | `#e5e5e5` | 모든 테두리·구분선 |
| `--text` / `--primary` | `#111111` | 본문 글자·**메인 컬러(블랙)**·주 CTA·선택 상태·긍정 표시 |
| `--text-2` | `#4a4a4a` | 보조 글자·버튼 hover |
| `--text-3` | `#8c8c8c` | 메타·캡션 |
| `--accent` | `#e9501f` | **포인트 컬러(오렌지)** — 자사 강조·핵심 배지·경고·진행률 |
| `--accent-soft` / `--accent-border` | `#fff3ee` / `#f9c8b8` | 오렌지 강조의 배경 / 테두리 |
| `--danger` | `#dc2626` | 오류·차단·하락 수치 |

- 블랙(`#111111`)이 주조색이고, 오렌지(`#E9501F`)는 핵심 강조에만 쓴다. 화면 전체를 주황색으로 채우지 않는다.
- 예외: 채널 브랜드 심볼(`ChannelBadge.tsx`), 장표 서식 도구의 글자색 선택 팔레트, 관리자 모니터의 AI 제공사 구분색.

## 3. Pretendard 타이포그래피 스케일 & 라운드 (`src/app/globals.css`, `src/app/layout.tsx`) [U 2026-11-27 / 2026-11-28 · U 2026-12-04]

- **폰트는 Pretendard 하나만** 쓴다. 모노 폰트·이탤릭·대문자 변환·자간 조정은 쓰지 않는다 (사용자가 장표 서식 도구로 직접 고르는 이탤릭·굵게는 예외).
- **기본 폰트**: `"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif` (`--font-pretendard`)
- **숫자 정렬**: 지표·표·차트 축 수치는 `.tabular-nums` (`font-variant-numeric: tabular-nums`) 적용 [D]
- **글자 굵기는 두 가지**: 강조 `600`(SemiBold) / 일반 `400`(Regular). PPTX 는 굵게(Bold) / 보통 두 가지로 대응한다.
- **공식 타이포그래피 스케일** (웹 ↔ PPTX 1:1 대응, 최소 하한 `12px`/`9pt`):

| 토큰 | 용도 | 굵기 | Web (`px`) | PPTX (`pt`) | CSS 변수 |
|---|---|---|---:|---:|---|
| `Display` | 표지 · 파트 간지 타이틀 | SemiBold (`600`) | 48px | 36pt | `--fs-display` |
| `Section` | 목차(Index) 파트 번호 · 간지 부제 | SemiBold (`600`) | 28px | 22pt | `--fs-section` |
| `KPI Value` | 핵심 숫자 인포그래픽 수치 | SemiBold (`600`) | 26px | 20pt | `--fs-kpi` |
| `Slide Title` | 각 장표 제목 | SemiBold (`600`) | 24px | 18pt | `--fs-slide-title` |
| `Headcopy` | 상단 1문장 결론 (Key Message) | SemiBold (`600`) | 16px | 13pt | `--fs-headcopy` |
| `Panel Title` | 차트 제목 · 패널 소제목 · 목차 항목 | SemiBold (`600`) | 14px | 11.5pt | `--fs-panel` |
| `Body` | 핵심 인사이트 불릿 · AS-IS/TO-BE | Regular (`400`) | 14px | 10.5pt | `--fs-body` |
| `Table Header` | 표 헤더 셀 | SemiBold (`600`) | 13px | 10pt | `--fs-table-th` |
| `Key Takeaway` | 하단 핵심 결론 스트립 (본문·표보다 크게, `FE-20`) | SemiBold (`600`) | 17px | 13pt | — |
| `Table Cell` | 표 본문 셀 | Regular (`400`) | 13px | 10pt | `--fs-table-td` |
| `Label / Badge` | 섹션 태그 · 채널 심볼 · KPI 라벨 | SemiBold (`600`) | 12px | 9.5pt | `--fs-label` |
| `Footnote` | 출처 각주 · 하이퍼링크 · 차트 축 · 페이지 번호 | Regular (`400`) | 12px | 9pt | `--fs-footnote` |

- **라운드는 `8px` 하나** (`--radius`): 버튼·입력창·칩·배지·카드·모달·장표 캔버스 모두 같다. 점·스피너 같은 원형만 `rounded-full`. PPTX 는 둥근 도형 반경 `0.08in` 하나 (`theme.py` `RADIUS_IN`).
- **선 두께는 `1px` 하나**: 모든 테두리·구분선. PPTX 는 `0.75pt` (`LINE_PT`).
- **그림자**: 카드·탭에는 쓰지 않는다. 화면 위에 뜨는 요소(모달·드로어·토스트·팝오버)만 `0 8px 24px rgba(17,17,17,0.12)` 하나. PPTX 도형에는 그림자를 넣지 않는다.
- **색 띠 금지**: 카드·헤더·장표의 위·아래·왼쪽·오른쪽 가장자리에 색 띠나 강조 막대를 붙이지 않는다. 강조가 필요하면 테두리 색(`--accent`)이나 배경(`--accent-soft`)으로 표시한다. 실제 진행률을 보여주는 막대는 예외.

## 4. 아이콘 & 채널 브랜드 심볼 [U 2026-11-27 / 2026-11-28]

- 일반 UI 아이콘은 **`lucide-react` 패키지(`https://lucide.dev/icons/`)만** 사용한다.
- SNS·커뮤니티·언론·데이터랩 등 **외부 채널/플랫폼 표기**에는 `src/components/ui/ChannelBadge.tsx` 의 전용 브랜드 SVG 심볼을 사용해 텍스트를 읽지 않아도 즉시 식별되게 한다 (`FE-7` 예외).

## 5. 차트 팔레트 (`FactbookCharts.tsx`) [D · U 2026-12-04]

- 자사(`OWN`) / 쇼핑 점유 강조: `#E9501F`
- 통합검색 SoS(`SEARCH_TREND`) / 경쟁 1(`COMPETITOR`): `#111111`
- 경쟁 2 · 3 / 보조 시리즈: `#4A4A4A`, `#8C8C8C`
- 장표 `3-1` (`DATALAB_SOS_BAR`) 은 웹과 PPTX 모두 **통합검색 SoS(%) + 쇼핑 클릭 점유율(%) 그룹 가로 막대차트**(`metricType="ALL"`)로 표시한다.
