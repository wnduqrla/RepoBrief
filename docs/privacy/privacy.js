// 개인정보 처리방침 언어 전환.
// 언어 목록은 index.html의 <article lang data-label>에서 읽으므로, 언어를 늘릴 때 이 파일은 고치지 않는다.
// 우선순위: ?lang= 주소 → 이 브라우저에서 마지막으로 고른 언어 → 맨 앞 article(영어).
(() => {
  const STORAGE_KEY = 'repobrief.privacy.lang';
  const articles = [...document.querySelectorAll('article[lang]')];
  const select = document.getElementById('lang');
  if (!articles.length || !select) return;

  const ids = articles.map((a) => a.lang);
  const supported = (lang) => (lang && ids.includes(lang) ? lang : null);

  function saved() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function save(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // 저장이 막힌 환경(시크릿 창 등)에서는 이번 방문에만 적용한다.
    }
  }

  function show(lang) {
    let title = '';
    for (const a of articles) {
      a.hidden = a.lang !== lang;
      if (a.lang === lang) title = a.querySelector('h1')?.textContent ?? '';
    }
    document.documentElement.lang = lang;
    document.title = `RepoBrief · ${title}`;
    document.getElementById('crumbTitle').textContent = title;
    select.value = lang;
  }

  for (const a of articles) select.append(new Option(a.dataset.label || a.lang, a.lang));

  const param = new URLSearchParams(location.search).get('lang');
  show(supported(param) ?? supported(saved()) ?? ids[0]);
  document.getElementById('langWrap').hidden = false;

  select.addEventListener('change', () => {
    show(select.value);
    save(select.value);
    const url = new URL(location.href);
    url.searchParams.set('lang', select.value);
    history.replaceState(null, '', url);
  });
})();
