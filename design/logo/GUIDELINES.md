# RepoBrief 로고 사용 가이드

**콘셉트 — Period:** 세 줄로 말하고 마침표. 길이가 줄어드는 세 줄은 문제·해결·대상 요약을, 호박색 마침표는 "짧게 끝난다"를 뜻합니다. 마침표가 이 로고를 흔한 '텍스트 정렬' 아이콘과 구별해 주는 표시이므로 어떤 버전에서도 빼지 않습니다.

## 파일

| 용도 | 파일 (`design/logo/final/`) |
|---|---|
| 기본 심볼 (밝은 배경) | `repobrief-symbol.svg` |
| 작은 크기 전용 심볼 (32px 이하) | `repobrief-symbol-small.svg` |
| 어두운 배경 | `repobrief-symbol-reversed.svg` · `repobrief-symbol-small-reversed.svg` |
| 단색 (인쇄·스탬프) | `repobrief-symbol-black.svg` · `repobrief-symbol-white.svg` · `repobrief-symbol-mono-1f2328.svg` |
| 가로형 조합 | `repobrief-horizontal.svg` · `-reversed.svg` · `-black.svg` |
| 세로형 조합 | `repobrief-stacked.svg` |
| 워드마크 단독 | `repobrief-wordmark.svg` |
| 확장 아이콘 원본 | `repobrief-icon.svg` (48px 초과, 여백 포함) · `repobrief-icon-small.svg` (16·32·48px) |
| 크롬 확장 아이콘 PNG | `public/icon/16.png` · `32.png` · `48.png` · `128.png` |
| 웹 아이콘 세트 | `design/logo/final/web/` (favicon.ico·svg, apple-touch, 192/512, maskable, webmanifest, `<head>` 코드) |
| 소개 보드 | `design/logo/board/board.html` · `slides/*.png` |

## 색상

| 이름 | HEX | RGB | CMYK (참고용 근사치) | 쓰임 |
|---|---|---|---|---|
| Brief Ink | `#1F2328` | 31 35 40 | 22 13 0 84 | 세 줄, 워드마크, 아이콘 타일 |
| Period Amber | `#F5A524` | 245 165 36 | 0 33 85 4 | 마침표 하나에만 |
| White | `#FFFFFF` | 255 255 255 | 0 0 0 0 | 어두운 배경 위 세 줄·워드마크 |

- 대비: Ink/흰색 15.8:1, Amber/Ink 7.7:1, Amber/다크(#0D1117) 9.3:1. Amber/흰색은 2.0:1이라 **글자·얇은 선에는 쓰지 않고** 마침표처럼 면으로만 씁니다.
- 인쇄 색(CMYK)은 화면 색에서 계산한 근사치입니다. 실제 인쇄 전에 교정쇄로 확인하세요. Pantone 지정은 하지 않았습니다.

## 여백과 최소 크기

- **여백:** 심볼의 막대 높이(= 마침표 지름, 이하 *x*)만큼 사방에 비워 둡니다. 가로형 조합도 같은 *x*를 씁니다.
- **최소 크기:** 기본 심볼 24px, 32px 이하에서는 `-small` 버전. 가로형 조합은 높이 24px 이상.
- 아이콘 타일은 16·32·48px에서 여백 없는 `icon-small`, 128px에서 여백이 있는 `icon`(크롬 웹스토어 권장: 96px 그림 + 16px 여백)을 씁니다.

## 배경

- 밝은 배경: 기본 심볼(Ink 줄 + Amber 점).
- 어두운 배경: 반전 버전(흰 줄 + Amber 점). 반전 버전은 번져 보이는 것을 막기 위해 줄을 1.5px(256 기준) 얇게 만들어 두었습니다.
- 사진·복잡한 배경: Ink 타일 아이콘 또는 흰색 단색 버전.

## 하지 말 것

- 마침표 빼기, 마침표를 다른 색(파랑·초록 등)으로 바꾸기, 점을 여러 개로 늘리기.
- 세 줄의 길이·순서를 바꾸거나 줄 수를 바꾸기.
- 늘리기·기울이기·회전, 그림자·그라데이션·외곽선 효과 넣기.
- 워드마크 글꼴을 바꾸거나 다시 타이핑하기 — 워드마크는 Mona Sans Bold(SIL OFL)를 윤곽선으로 만든 것입니다.
- GitHub 로고(Octocat 등)와 붙여서 공식 GitHub 제품처럼 보이게 하기.

## 참고

- 워드마크 글꼴: Mona Sans (GitHub, SIL Open Font License 1.1) — 로고 사용 가능. 파일 안에는 글꼴이 아니라 윤곽선만 들어 있습니다.
- 상표 등록 가능 여부는 확인하지 않았습니다. 정식 출시 전 상표 검색(전문 검색 권장)과 이미지 역검색을 해 보세요.
