import type { ErrorKind, ModelId } from './types';

/**
 * 지원 언어. 새 언어를 추가할 때는 Locale·LOCALES·MESSAGES에 한 항목씩 더하면 된다.
 * (요약 출력 지시문은 lib/prompt.ts의 SYSTEM_INSTRUCTIONS, 확장 이름은 public/_locales)
 */
export type Locale = 'ko' | 'en';

export const LOCALES: { id: Locale; label: string }[] = [
  { id: 'ko', label: '한국어' },
  { id: 'en', label: 'English' },
];

/** 브라우저 언어로 기본 언어를 정한다. 지원하지 않는 언어는 영어. */
export function detectLocale(lang: string): Locale {
  const base = lang.toLowerCase().split('-')[0];
  return LOCALES.some((l) => l.id === base) ? (base as Locale) : 'en';
}

export interface Messages {
  summarize: string;
  labels: { problem: string; solution: string; audience: string };
  lowInfo: string;
  openOptions: string;
  retry: string;
  error(kind: ErrorKind, retryAfterSec?: number): string;
  models: Record<ModelId, { description: string }>;
  options: {
    appName: string;
    settings: string;
    tagline: string;
    okTitle: string;
    okBefore: string;
    okLink: string;
    okAfter: string;
    errTitle: string;
    errBody: string;
    keySection: string;
    connected: string;
    notConnected: string;
    keyLabel: string;
    keyPlaceholder: string;
    showKey: string;
    hideKey: string;
    keyCaption: string;
    getKey: string;
    modelSection: string;
    recommended: string;
    autoSection: string;
    autoTitle: string;
    autoHint: string;
    tokenSection: string;
    tokenHint: string;
    tokenSave: string;
    tokenSaved(limit: number): string;
    tokenRemoved: string;
    showToken: string;
    hideToken: string;
    tokenInvalid: string;
    getToken: string;
    languageSection: string;
    languageCaption: string;
    save: string;
    saving: string;
    saveHint: string;
    cacheSection: string;
    cacheTitle: string;
    cacheCount(n: number): string;
    cacheHint: string;
    clearCache: string;
    privacyNote: string;
    privacyLink: string;
    emptyKey: string;
    invalidKey: string;
    networkError: string;
    otherError: string;
  };
}

const ko: Messages = {
  summarize: '요약',
  labels: { problem: '문제', solution: '해결', audience: '대상' },
  lowInfo: '정보 부족',
  openOptions: '설정 열기',
  retry: '다시 시도',
  error(kind, sec) {
    const retry = sec !== undefined ? ` ${sec}초 뒤에 다시 시도해 주세요.` : '';
    switch (kind) {
      case 'no-key':
        return 'Gemini API 키를 먼저 설정해 주세요.';
      case 'invalid-key':
        return 'API 키가 올바르지 않아요. 설정에서 다시 확인해 주세요.';
      case 'rate-limited':
        return `오늘 무료 한도를 다 썼거나 잠시 너무 많이 요청했어요.${retry}`;
      case 'github-rate-limited':
        return `GitHub 요청 한도에 걸렸어요.${retry || ' 잠시 후 다시 시도해 주세요.'}`;
      case 'busy':
        return 'Gemini 서버가 지금 붐벼요. 잠시 후 다시 시도해 주세요.';
      case 'private':
        return '비공개 레포는 지원하지 않아요.';
      case 'network':
        return '네트워크 오류가 발생했어요.';
      case 'unknown':
        return '요약 중 문제가 생겼어요.';
    }
  },
  models: {
    'gemini-3.1-flash-lite': {
      description: '가장 빠르고 무료 한도가 넉넉해요. 목록을 훑으며 판단할 때 좋아요.',
    },
    'gemini-3.8-flash': {
      description: '조금 더 꼼꼼하게 요약하지만 느리고 무료 한도가 적어요.',
    },
  },
  options: {
    appName: 'RepoBrief',
    settings: '설정',
    tagline: 'GitHub 트렌딩·피드에서 레포를 문제·해결·대상 세 줄로 요약해요.',
    okTitle: '연결됐어요.',
    okBefore: '이제 ',
    okLink: 'GitHub 트렌딩',
    okAfter: '이나 피드에서 Star 옆 ✦ 요약을 눌러보세요.',
    errTitle: '키를 확인하지 못했어요.',
    errBody: '키가 올바른지, 앞뒤에 공백이 없는지 확인해 주세요.',
    keySection: 'Gemini API 키',
    connected: '연결됨',
    notConnected: '연결 안 됨',
    keyLabel: 'API 키',
    keyPlaceholder: 'Gemini API 키를 붙여넣으세요',
    showKey: '키 보기',
    hideKey: '키 숨기기',
    keyCaption: '키는 이 브라우저에만 저장되고, Google Gemini 요청에만 쓰여요.',
    getKey: 'Google AI Studio에서 무료로 발급받기',
    modelSection: '모델',
    recommended: '추천',
    autoSection: '자동 요약',
    autoTitle: '피드·트렌딩에서 보이는 레포 자동 요약',
    autoHint: '화면에 나타난 레포를 버튼 없이 바로 요약해요. 그만큼 Gemini 무료 한도를 더 써요.',
    tokenSection: 'GitHub 토큰 (선택)',
    tokenHint: '넣으면 GitHub 요청 한도가 시간당 60회에서 5,000회로 늘어요. 공개 저장소 읽기 전용 토큰이면 충분해요.',
    tokenSave: '토큰 확인 후 저장',
    tokenSaved: (limit) => `저장했어요 · 시간당 ${limit.toLocaleString('ko-KR')}회`,
    tokenRemoved: '토큰을 지웠어요.',
    showToken: '토큰 보기',
    hideToken: '토큰 숨기기',
    tokenInvalid: '토큰이 올바르지 않아요.',
    getToken: '토큰 만들기',
    languageSection: '언어',
    languageCaption: '설정 화면, 요약 버튼, 요약 결과에 모두 적용돼요.',
    save: '연결 테스트 후 저장',
    saving: '확인하는 중…',
    saveHint: '저장하기 전에 키가 동작하는지 먼저 확인해요.',
    cacheSection: '저장된 요약',
    cacheTitle: '요약 캐시',
    cacheCount: (n) => `요약한 레포 ${n}개`,
    cacheHint: '7일 동안 보관하고 다시 열 때 바로 보여줘요.',
    clearCache: '캐시 비우기',
    privacyNote:
      '무료 티어에서는 보낸 내용(공개 README)이 Google 서비스 개선에 쓰일 수 있어요. 비공개 레포는 아무것도 보내지 않아요.',
    privacyLink: '개인정보 처리방침',
    emptyKey: 'API 키를 입력해 주세요.',
    invalidKey: '키가 올바르지 않아요. 다시 확인해 주세요.',
    networkError: '네트워크 오류로 확인하지 못했어요.',
    otherError: '확인 중 문제가 생겼어요.',
  },
};

const en: Messages = {
  summarize: 'Summarize',
  labels: { problem: 'Problem', solution: 'Solution', audience: 'Audience' },
  lowInfo: 'Limited info',
  openOptions: 'Open settings',
  retry: 'Try again',
  error(kind, sec) {
    const retry = sec !== undefined ? ` Try again in ${sec}s.` : '';
    switch (kind) {
      case 'no-key':
        return 'Set your Gemini API key first.';
      case 'invalid-key':
        return 'Your API key is invalid. Check it in settings.';
      case 'rate-limited':
        return `You've hit the free limit or sent too many requests.${retry}`;
      case 'github-rate-limited':
        return `GitHub rate limit reached.${retry || ' Try again shortly.'}`;
      case 'busy':
        return 'Gemini is busy right now. Please try again in a moment.';
      case 'private':
        return "Private repositories aren't supported.";
      case 'network':
        return 'A network error occurred.';
      case 'unknown':
        return 'Something went wrong while summarizing.';
    }
  },
  models: {
    'gemini-3.1-flash-lite': {
      description: 'Fastest, with the most generous free limit. Great for skimming lists.',
    },
    'gemini-3.8-flash': {
      description: 'A bit more thorough, but slower with a smaller free limit.',
    },
  },
  options: {
    appName: 'RepoBrief',
    settings: 'Settings',
    tagline: 'Summarize repos on GitHub Trending and your feed in three lines: problem, solution, audience.',
    okTitle: 'Connected.',
    okBefore: 'Now click ✦ Summarize next to Star on ',
    okLink: 'GitHub Trending',
    okAfter: ' or your feed.',
    errTitle: "Couldn't verify the key.",
    errBody: 'Check that the key is correct and has no extra spaces.',
    keySection: 'Gemini API key',
    connected: 'Connected',
    notConnected: 'Not connected',
    keyLabel: 'API key',
    keyPlaceholder: 'Paste your Gemini API key',
    showKey: 'Show key',
    hideKey: 'Hide key',
    keyCaption: 'Your key stays in this browser and is only sent to Google Gemini.',
    getKey: 'Get a free key from Google AI Studio',
    modelSection: 'Model',
    recommended: 'Recommended',
    autoSection: 'Auto summary',
    autoTitle: 'Summarize repositories as they appear',
    autoHint: 'Summarizes repositories on your feed and Trending as they scroll into view. Uses more of your Gemini free limit.',
    tokenSection: 'GitHub token (optional)',
    tokenHint: 'Raises the GitHub limit from 60 to 5,000 requests per hour. A read-only token for public repositories is enough.',
    tokenSave: 'Check & save token',
    tokenSaved: (limit) => `Saved · ${limit.toLocaleString('en-US')} requests/hour`,
    tokenRemoved: 'Token removed.',
    showToken: 'Show token',
    hideToken: 'Hide token',
    tokenInvalid: "This token isn't valid.",
    getToken: 'Create a token',
    languageSection: 'Language',
    languageCaption: 'Applies to this page, the summary button, and summaries.',
    save: 'Test connection & save',
    saving: 'Checking…',
    saveHint: 'We check that the key works before saving.',
    cacheSection: 'Saved summaries',
    cacheTitle: 'Summary cache',
    cacheCount: (n) => `${n} ${n === 1 ? 'repo' : 'repos'} summarized`,
    cacheHint: 'Kept for 7 days and shown instantly when you reopen them.',
    clearCache: 'Clear cache',
    privacyNote:
      'On the free tier, what you send (public READMEs) may be used to improve Google products. Nothing is sent for private repositories.',
    privacyLink: 'Privacy policy',
    emptyKey: 'Enter an API key.',
    invalidKey: 'This key is invalid. Please check it.',
    networkError: "Couldn't verify because of a network error.",
    otherError: 'Something went wrong while checking.',
  },
};

export const MESSAGES: Record<Locale, Messages> = { ko, en };

export function messages(locale: Locale): Messages {
  return MESSAGES[locale] ?? MESSAGES.en;
}
