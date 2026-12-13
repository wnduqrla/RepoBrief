# 크롬 웹스토어 등록 자료

## 이름
RepoBrief – GitHub 레포 세 줄 요약 *(`public/_locales/ko/messages.json`과 같음, 짧은 이름: RepoBrief)*

## 짧은 설명 (132자 이하)
GitHub 트렌딩·피드에서 버튼 한 번으로 레포를 문제·해결·대상 세 줄 한국어로 요약해요. 내 Gemini API 키로 동작해요.

## 자세한 설명
GitHub 트렌딩과 피드에는 흥미로운 레포가 많지만, 영어 README를 다 읽고 나서야 나에게 필요한지 알 수 있어요.

RepoBrief는 각 레포의 Star 버튼 옆에 "요약" 버튼을 붙여요. 누르면 그 레포를 한국어 세 줄로 정리해 보여줘요.
- 문제: 이 프로젝트가 어떤 불편함에서 출발했는지
- 해결: 그 문제를 어떻게 푸는지
- 대상: 누구에게 필요한지

특징
- GitHub 화면에 자연스럽게 녹아드는 디자인 (라이트·다크 테마 자동 지원)
- 궁금한 레포만 골라서 요약하므로 API 한도를 아낄 수 있어요
- 선택 기능인 자동 요약(기본 꺼짐)을 켜면 화면에 보이는 레포를 알아서 요약해요. Gemini 무료 한도를 더 많이 써요
- 결과가 생성되는 대로 바로 보여줘서 빨라요
- 한 번 요약한 레포는 7일 동안 저장해 즉시 다시 보여줘요
- 서버 없이 동작하고, 키는 내 브라우저에만 저장돼요

사용 방법
1. 설치 후 열리는 설정 화면에서 Google AI Studio의 무료 Gemini API 키를 붙여넣어요.
2. github.com/trending 또는 피드에서 Star 옆 "요약"을 눌러요.

## 카테고리
개발자 도구

## 권한 사용 이유
- `storage`: Gemini API 키, 선택 입력한 GitHub 토큰, 모델·자동 요약 설정, 요약 결과(7일), 공개 레포 정보(24시간)를 브라우저에 저장합니다.
- `https://raw.githubusercontent.com/*`: REST API 요청 한도를 사용하지 않고 직접 요약하거나 자동 요약이 요약하는 공개 레포의 README를 가져옵니다.
- `https://api.github.com/*`: README를 찾지 못하거나 카드에 설명·언어가 없을 때만 레포의 메타데이터를 가져옵니다. GitHub 토큰을 넣었다면 이 브라우저(`chrome.storage.local`)에만 저장되고 api.github.com 요청에만 쓰이며, 저장할 때 `api.github.com/rate_limit`으로 한 번 확인합니다.
- `https://generativelanguage.googleapis.com/*`: 사용자의 키로 Google Gemini API에 요약을 요청합니다.
- 콘텐츠 스크립트 `https://github.com/*`: 트렌딩·피드 화면에 요약 버튼과 요약 박스를 표시하고, 카드의 설명과 언어를 읽습니다.

## 단일 목적 설명
GitHub 레포를 한국어 세 줄(문제·해결·대상)로 요약해 GitHub 화면 안에 보여줍니다.

## 개인정보 처리방침 URL
https://<GitHub 사용자명>.github.io/<저장소 이름>/privacy/ *(저장소를 공개하고 GitHub Pages를 `main` 브랜치 `/docs`로 켠 뒤 채우기)*

## 스크린샷 (1280×800 PNG, `store/screenshots/`)
1. `01-trending.png` — 트렌딩 · 라이트 테마 · 요약 두 개 펼친 상태
2. `02-settings.png` — 설정 화면 · 연결됨 상태
3. *(선택)* 피드 화면 — 실제 계정으로 찍으면 팔로우한 사람들의 이름과 활동이 보여서 넣지 않았다. 필요하면 테스트 계정으로 찍는다.
