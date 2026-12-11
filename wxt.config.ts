import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    // 이름·설명은 public/_locales/<언어>/messages.json (웹스토어 등록 언어별로 표시)
    name: '__MSG_extName__',
    short_name: '__MSG_extShortName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage'],
    host_permissions: [
      'https://api.github.com/*',
      'https://raw.githubusercontent.com/*',
      'https://generativelanguage.googleapis.com/*',
    ],
  },
  hooks: {
    // 설정 화면의 "개인정보 처리방침" 링크용. 원본은 docs/privacy/ 하나만 유지한다.
    'build:publicAssets': (wxt, files) => {
      files.push(
        { absoluteSrc: resolve(wxt.config.root, 'docs/privacy/index.html'), relativeDest: 'privacy.html' },
        { absoluteSrc: resolve(wxt.config.root, 'docs/privacy/privacy.js'), relativeDest: 'privacy.js' },
      );
    },
  },
});
