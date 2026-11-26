# 배포 방법

## 흐름

1. feature 브랜치에서 작업하고 main으로 PR을 연다. CI가 커밋 메시지 형식·타입 검사·테스트·빌드를 확인한다.
2. **Rebase and merge**로 main에 합친다.
3. `feat` / `fix` / `perf` 커밋이 들어오면 release-please가 **Release PR**(버전 올림 + CHANGELOG)을 열거나 갱신한다.
   `docs` / `chore` / `refactor` / `test` / `ci` / `build` / `style`만 들어오면 아무 일도 없다.
4. 배포할 때가 되면 Release PR을 merge한다. 그러면
   태그(`vX.Y.Z`)와 GitHub Release 생성 → zip 빌드·첨부 → 크롬 웹스토어 업로드·심사 제출이 자동으로 진행된다.

| 커밋 | 버전 |
|---|---|
| `fix: …`, `perf: …` | 1.0.0 → 1.0.1 |
| `feat: …` | 1.0.0 → 1.1.0 |
| `feat!: …` 또는 본문에 `BREAKING CHANGE:` | 1.0.0 → 2.0.0 |

커밋 제목은 그대로 CHANGELOG와 릴리스 노트에 들어가므로 사용자가 읽을 문장으로 쓴다.

## 처음 한 번 설정

### GitHub 저장소

- **Settings → General → Pull Requests**: "Allow rebase merging"만 켜고 merge commit·squash는 끈다. "Automatically delete head branches"를 켠다.
- **Settings → Actions → General → Workflow permissions**: "Allow GitHub Actions to create and approve pull requests"를 켠다. (release-please가 Release PR을 만들려면 필요)
- **Settings → Rules → Rulesets** (main): PR 필수, linear history 필수, status check `Test and build` 필수.
  Release PR은 GitHub Actions 토큰으로 만들어져 CI가 돌지 않으므로, bypass 목록에 Repository admin을 넣어 직접 merge할 수 있게 한다.
- **Settings → Secrets and variables → Actions**
  - Variables: `CWS_PUBLISHER_ID`, `CWS_EXTENSION_ID`
  - Secret: `CWS_SERVICE_ACCOUNT_KEY` (서비스 계정 JSON 키 파일 내용 전체)

### Google Cloud 서비스 계정

1. Google Cloud 콘솔에서 프로젝트를 만들고 **Chrome Web Store API**를 사용 설정한다.
2. IAM → 서비스 계정에서 계정을 만든다. 역할은 추가하지 않아도 된다.
3. 그 서비스 계정의 **키 → 새 키 만들기 → JSON**으로 키를 내려받아 위 Secret에 붙여넣고, 파일은 지운다.
4. 크롬 웹스토어 개발자 대시보드 **설정 → 서비스 계정**에 서비스 계정 이메일을 추가하고 저장한다.

## 실패했을 때

- **이전 버전이 아직 심사 중**: 업로드 전에 멈춘다. 심사가 끝난 뒤 Actions에서 실패한 `publish` 작업을 **Re-run failed jobs**로 다시 돌린다.
- **업로드 거부(버전이 같거나 낮음)**: Release PR을 거치지 않고 버전을 바꾼 경우다. `package.json`과 `.release-please-manifest.json`의 버전을 확인한다.
- **웹스토어 단계만 실패**: GitHub Release와 zip은 이미 만들어져 있으니, 급하면 Release에 첨부된 zip을 대시보드에 직접 올려도 된다.
