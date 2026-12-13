<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/final/repobrief-horizontal-reversed.svg">
    <img src="design/logo/final/repobrief-horizontal.svg" alt="RepoBrief" height="56">
  </picture>
</p>

<p align="center"><a href="README.md">English</a> · <b>한국어</b></p>

<p align="center">GitHub 트렌딩과 피드에서, 레포가 무엇인지 세 줄로 바로 알려줘요.</p>

<img src="docs/screenshot-ko.png" alt="Star 옆 요약 버튼을 누르면 레포의 문제·해결·대상이 세 줄로 열리는 모습" width="100%">

## 설치

1. [크롬 웹스토어](https://chromewebstore.google.com/detail/ocifgdhheoflooohcgokjlafnjnglanc)에서 RepoBrief를 설치해요.
2. [Google AI Studio](https://aistudio.google.com/apikey)에서 Gemini API 키를 무료로 발급받아요.
3. 자동으로 열리는 설정 화면에 붙여넣고 **연결 테스트 후 저장**을 눌러요.

이제 [트렌딩](https://github.com/trending)이나 [피드](https://github.com/)에서 Star 옆 **✦ 요약**을 눌러보세요.

선택: 설정에서 자동 요약을 켜면(기본 꺼짐) 화면에 보이는 레포를 알아서 요약해요. Gemini 무료 한도를 더 많이 써요.

## 개인정보

- API 키는 이 브라우저에만 저장되고, Google Gemini에만 보내요.
- 선택 입력하는 GitHub 토큰은 이 브라우저(`chrome.storage.local`)에만 저장되고 api.github.com 요청에만 쓰여요. 저장할 때 `api.github.com/rate_limit`으로 한 번 확인해요.
- README는 `raw.githubusercontent.com`에서 가져오고, README를 찾지 못하거나 카드에 설명·언어가 없을 때만 `api.github.com`을 써요. 화면에 보이는 설명·언어와 README를 요약 버튼을 눌렀을 때, 또는 자동 요약을 켰다면 화면에 보이는 레포에 대해 Gemini로 보내요. 여러 레포를 한 번에 묶어 보낼 수 있어요. 서버나 분석 도구는 없어요.
- Gemini 무료 티어에서는 요청 내용이 Google 서비스 개선에 쓰일 수 있어요. [개인정보 처리방침](https://wnduqrla.github.io/RepoBrief/privacy/?lang=ko)

## 라이선스

[MIT](LICENSE)
