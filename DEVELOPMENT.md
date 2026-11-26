# 개발 규칙

## 브랜치 흐름

1. 작업마다 `main`에서 `feature/작업명` 브랜치와 **워크트리를 새로** 만든다.
   ```bash
   git worktree add ../RepoBrief-작업명 -b feature/작업명 main
   cd ../RepoBrief-작업명 && pnpm install
   ```
2. 작업 후 `main`으로 PR을 연다. CI(커밋 형식·타입 검사·테스트·빌드)가 통과해야 한다.
3. **Rebase and merge**로 합친다. (다른 merge 방식은 꺼져 있다)
4. 머지 후 워크트리와 로컬 브랜치를 지운다.
   ```bash
   git worktree remove ../RepoBrief-작업명
   git branch -D feature/작업명
   ```
5. 머지된 커밋에 따라 Release PR이 자동으로 생기거나 갱신된다.

| Release PR 생성 | Release PR 생성 안 함 |
|---|---|
| `feat`, `fix`, `perf`, `revert`, `deps`, `!`(breaking) | `docs`, `chore`, `refactor`, `test`, `ci`, `build`, `style` |

## 커밋 규칙

형식: `<prefix>: <설명>` — scope(`feat(options):` 같은 괄호)는 쓰지 않는다.

```
feat: support the search results page
fix: keep the key field focused
docs: update README
```

| prefix | 용도 |
|---|---|
| `feat` | 새 기능 |
| `fix` | 버그 수정 |
| `perf` | 성능 개선 |
| `revert` | 이전 커밋 되돌리기 |
| `deps` | 의존성 업데이트 |
| `docs` | 문서 |
| `chore` | 기타 잡무 |
| `refactor` | 동작 변화 없는 구조 개선 |
| `test` | 테스트 |
| `ci` | CI·워크플로 |
| `build` | 빌드 설정 |
| `style` | 포맷·공백 |

- 제목은 영어로, 한 줄로 짧고 명확하게 쓴다. 무엇이 바뀌는지만 적는다.
- 제목이 그대로 CHANGELOG와 릴리스 노트에 들어간다.
- 형식에 맞지 않는 커밋이 있으면 PR의 CI가 실패한다.

## PR 규칙

- PR 본문은 반드시 템플릿(문제 · 해결 · 스크린샷 · 실행 영상)을 쓴다.
- 섹션마다 핵심만 짧게 쓴다.
- 코드·구현이 아니라 **사용자가 보는 기능과 동작** 기준으로 쓴다.
  - O: "요약 버튼을 누르면 결과가 바로 열린다"
  - X: "controller에서 캐시 조회 순서를 변경"
- 해당 없는 섹션은 "없음"이라고 쓴다.

## 배포

Release PR을 머지하면 배포가 진행된다.

1. `package.json` 버전과 `CHANGELOG.md`가 갱신된다.
2. `vX.Y.Z` 태그와 GitHub Release가 생성된다.
3. 빌드한 zip이 Release에 첨부되고, 크롬 웹스토어에 업로드되어 심사에 제출된다.

버전은 `MAJOR.MINOR.PATCH`이며 커밋 prefix로 정해진다. 여러 커밋이 섞이면 가장 큰 쪽을 따른다.

| 커밋 | 올라가는 자리 | 예 |
|---|---|---|
| `feat!:` 또는 본문에 `BREAKING CHANGE:` | MAJOR | 1.2.3 → 2.0.0 |
| `feat` | MINOR | 1.2.3 → 1.3.0 |
| `fix`, `perf`, `revert`, `deps` | PATCH | 1.2.3 → 1.2.4 |

초기 설정과 실패 시 대처는 [RELEASING.md](RELEASING.md)를 참고한다.
