/** GitHub DOM이 바뀌면 이 파일만 고친다. 2026-11-26 실제 트렌딩·피드 DOM 기준. */
export const SELECTORS = {
  /** Star/Starred 버튼 묶음. 트렌딩과 피드가 같은 구조를 쓴다. */
  starContainer: '.js-social-container.starring-container',
  /** 레포를 알려주는 폼. action이 /{owner}/{repo}/star 또는 /unstar */
  starForm: 'form[action$="/star"], form[action$="/unstar"]',
  /** 트렌딩 한 줄 */
  trendingHost: 'article.Box-row',
  /** 피드의 레포 카드 하나(묶음 카드면 레포마다 하나) */
  feedHost: 'section[aria-label^="repository body"]',
} as const;

/** 우리가 주입하는 Shadow DOM 호스트 태그 */
export const UI_TAGS = ['grs-button', 'grs-panel'] as const;
