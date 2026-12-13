# Chrome Web Store 등록정보 — 붙여넣기용

패키지 제목·요약은 zip의 `_locales`에서 자동으로 들어가므로 입력하지 않는다.

## 영어 – en (기본 언어)

### 설명
```
GitHub Trending and your feed are full of interesting repositories, but you often have to read a long README before you know whether one is for you.

RepoBrief adds a "Summarize" button next to each repository's Star button. One click gives you three lines:
- Problem: what pain point the project starts from
- Solution: how it solves it
- Audience: who needs it

Features
- Looks and feels like a native GitHub feature (light and dark themes)
- Summarize only the repos you care about, so your free API quota lasts
- Optional auto summary (off by default) summarizes the repos visible on screen, using more of your Gemini free limit
- Results stream in as they're generated
- Summaries are cached for 7 days and reopen instantly
- English and Korean (switch in settings; summaries follow the language you choose)
- No server: your key stays in your browser

How to use
1. Paste a free Gemini API key from Google AI Studio into the settings page that opens after install.
2. On github.com/trending or your feed, click "Summarize" next to Star.
```

### 현지화된 스크린샷
`store/upload/en/screenshot-1280x800.png`

## 한국어 – ko

### 설명
```
GitHub 트렌딩과 피드에는 흥미로운 레포가 많지만, 긴 README를 다 읽고 나서야 나에게 필요한지 알 수 있어요.

RepoBrief는 각 레포의 Star 버튼 옆에 "요약" 버튼을 붙여요. 한 번 누르면 세 줄로 정리해 보여줘요.
- 문제: 이 프로젝트가 어떤 불편함에서 출발했는지
- 해결: 그 문제를 어떻게 푸는지
- 대상: 누구에게 필요한지

특징
- GitHub 화면에 자연스럽게 녹아드는 디자인 (라이트·다크 테마 지원)
- 궁금한 레포만 골라서 요약하므로 무료 API 한도를 아낄 수 있어요
- 선택 기능인 자동 요약(기본 꺼짐)을 켜면 화면에 보이는 레포를 알아서 요약해요. Gemini 무료 한도를 더 많이 써요
- 결과가 생성되는 대로 바로 보여줘요
- 한 번 요약한 레포는 7일 동안 저장해 즉시 다시 보여줘요
- 한국어·영어 지원 (설정에서 바꾸면 요약도 그 언어로 나와요)
- 서버 없이 동작하고, 키는 내 브라우저에만 저장돼요

사용 방법
1. 설치 후 열리는 설정 화면에 Google AI Studio에서 받은 무료 Gemini API 키를 붙여넣어요.
2. github.com/trending 또는 피드에서 Star 옆 "요약"을 눌러요.
```

### 현지화된 스크린샷
`store/upload/ko/screenshot-1280x800.png`

## 모든 언어 공통

| 항목 | 값 |
|---|---|
| 카테고리 | 개발자 도구 |
| 스토어 아이콘 | `public/icon/128.png` |
| 전 언어 공통 스크린샷 | `store/upload/en/screenshot-1280x800.png` |
| 작은 프로모션 타일 | `store/upload/promo-tile-440x280.png` |
| 마키 프로모션 타일 | 비워 둠 (선택) |
| 프로모션 동영상 | 비워 둠 |
| 공식 URL | 비워 둠 (Search Console 소유 확인이 필요) |
| 홈페이지 URL | `https://github.com/wnduqrla/RepoBrief` |
| 지원 URL | `https://github.com/wnduqrla/RepoBrief/issues` |
| 성인용 콘텐츠 | 끔 |

홈페이지·지원 URL은 레포를 public으로 바꾼 뒤에 열린다.

## 개인정보 보호 탭 (언어 구분 없음, 영어로 입력)

### 전용 목적 설명
```
RepoBrief summarizes GitHub repositories in three lines (problem, solution, audience) directly on GitHub Trending and the GitHub feed. When the user clicks the Summarize button next to a repository's Star button (or, only if the user turns on the optional auto summary setting, when a repository appears on screen on the feed or Trending), it reads the description and language shown on the card, fetches the repository's README, and asks the Google Gemini API, using the user's own API key, for a short summary shown inline on the page.
```

### storage 사용 근거
```
Stores the user's own Gemini API key, the optional GitHub token, the selected model and language, the optional auto summary setting, and cached summaries (kept up to 7 days so the same repository is not summarized twice) and a 24-hour cache of repository information in chrome.storage.local. The GitHub token is stored only in this browser and sent only to api.github.com. Nothing is synced or sent to a developer server, and the user can clear it from the settings page.
```

### 호스트 권한 사용 근거
```
https://github.com/* (content script): adds the Summarize button next to Star, reads the description and primary language shown on the card, and shows the summary panel on GitHub Trending and the feed.
https://raw.githubusercontent.com/*: fetches the README of the repository the user chooses to summarize or that auto summary summarizes.
https://api.github.com/*: fetches the repository description, topics and primary language only when no README is found or the card shows no description or language. If the user adds an optional GitHub token, it is sent only to this host (and checked once on save via api.github.com/rate_limit).
https://generativelanguage.googleapis.com/*: sends that repository information to the Google Gemini API with the user's own API key to generate the summary, on click or, only if the user enabled auto summary, for repositories visible on screen. Several repositories may be sent in one request.
No other sites are accessed.
```

### 사용자 데이터 사용
- 체크: 인증 정보 (Gemini API 키와 선택 입력한 GitHub 토큰을 저장하고 각각 Gemini·api.github.com 요청에 담음)
- 체크: 웹사이트 콘텐츠 (사용자가 고른 레포의 README·설명을 Gemini로 보냄)
- 나머지 7개: 체크하지 않음
- 아래 확인 3개: 모두 체크

### 개인정보처리방침 URL
```
https://wnduqrla.github.io/RepoBrief/privacy/
```
레포 public 전환 + GitHub Pages(main 브랜치 /docs) 활성화 후에 열린다.
