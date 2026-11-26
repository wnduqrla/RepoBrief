import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: '레포 3줄 요약',
    description: 'GitHub 트렌딩·피드에서 레포를 문제·해결·대상 세 줄로 요약해요.',
    permissions: ['storage'],
    host_permissions: ['https://api.github.com/*', 'https://generativelanguage.googleapis.com/*'],
  },
  hooks: {
    // 설정 화면의 "개인정보 처리방침" 링크용. 원본은 docs/privacy/index.html 하나만 유지한다.
    'build:publicAssets': (wxt, files) => {
      files.push({
        absoluteSrc: resolve(wxt.config.root, 'docs/privacy/index.html'),
        relativeDest: 'privacy.html',
      });
    },
  },
});
