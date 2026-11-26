<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/final/repobrief-horizontal-reversed.svg">
    <img src="design/logo/final/repobrief-horizontal.svg" alt="RepoBrief" height="56">
  </picture>
</h1>

[English](README.md) · **한국어**

GitHub 트렌딩과 피드에서 **요약 버튼 한 번**이면, 그 레포가 무엇인지 세 줄로 알려주는 크롬 확장이에요.

<p align="center">
  <img src="docs/screenshot-ko.png" alt="Star 옆 요약 버튼을 누르면 문제·해결·대상 세 줄 요약이 열리는 모습" width="760">
</p>

| | |
|---|---|
| **문제** | 이 프로젝트가 어떤 불편함에서 출발했는지 |
| **해결** | 그 문제를 어떻게 푸는지 |
| **대상** | 누구에게 필요한지 |

영어 README를 다 읽지 않아도, 나에게 필요한 레포인지 몇 초 만에 판단할 수 있어요.

## 이런 분께

- GitHub 피드와 트렌딩을 자주 둘러보는 분
- 영어 README를 하나하나 번역해 읽는 게 번거로운 분
- 흥미로운 레포만 골라서 빠르게 확인하고 싶은 분

## 설치

1. 크롬 웹스토어에서 설치해요. *(심사 후 링크 추가)*
2. 설치하면 설정 화면이 열려요. [Google AI Studio](https://aistudio.google.com/apikey)에서 Gemini API 키를 무료로 발급받아요.
3. 키를 붙여넣고 **연결 테스트 후 저장**을 누르면 끝이에요.

이제 [트렌딩](https://github.com/trending)이나 [피드](https://github.com/)에서 Star 버튼 옆 **✦ 요약**을 눌러보세요.

## 무엇을, 어디로 보내나요?

- **API 키**는 이 브라우저에만 저장돼요(`chrome.storage.local`). 다른 기기와 동기화하지 않아요.
- 버튼을 누른 **공개 레포**의 설명·토픽·README만 보내요. 버튼에 마우스를 잠시 올리면 빠른 응답을 위해 README만 미리 받아 둬요. 받는 곳은 딱 두 곳이에요.
  - `api.github.com`: README를 가져와요.
  - `generativelanguage.googleapis.com`: Google Gemini가 요약해요.
- 비공개 레포는 아무것도 보내지 않아요.
- 서버, 분석 도구, 로그 수집이 없어요.
- 무료 티어에서는 보낸 내용이 Google 서비스 개선에 쓰일 수 있어요.
- 자세한 내용은 [개인정보 처리방침](docs/privacy/index.html)에 있어요.

## 알아두면 좋은 것

- 한 번 요약한 레포는 7일 동안 저장해 두고 바로 보여줘요.
- 기본 모델은 `Gemini 3.1 Flash-Lite`예요. 설정에서 `Gemini 3.8 Flash`로 바꿀 수 있어요.
- 한국어와 영어를 지원해요. 설정에서 언어를 바꾸면 설정 화면, 버튼, 요약 결과가 모두 그 언어로 나와요. 기본값은 브라우저 언어예요.
- Gemini 서버가 붐비면 자동으로 다시 요청하고, 무료 한도를 넘으면 언제 다시 시도하면 되는지 알려줘요.

## 개발

```bash
pnpm install
pnpm dev      # 개발용 크롬이 열리고 확장이 자동으로 로드돼요
pnpm test     # 단위 테스트
pnpm build    # .output/chrome-mv3
pnpm zip      # 웹스토어 제출용 zip
```

GitHub 화면 구조가 바뀌면 [`lib/selectors.ts`](lib/selectors.ts)만 고치면 돼요.
